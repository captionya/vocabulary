/**
 * 模型代理（硬规则 1、3）。
 *
 * 前端 POST 同域的 /api/chat：
 *   请求头  X-Access-Token（访问口令）、X-Model-Key（模型 key）
 *   请求体  { service, model, messages, stream?, max_tokens?, temperature? }
 * 成功：上游的回复原样透传（流式就是 SSE）。
 * 失败：JSON { error: { kind, status, raw } }。
 *   kind = badToken | badOrigin | rateLimit | badKey | server
 *
 * 环境变量（Cloudflare 后台）：ACCESS_TOKEN、ALLOWED_ORIGINS。
 * 不保存、不记录请求头和请求内容：这个文件里没有任何日志语句。
 */

// 白名单：只转发给这两个服务，目标地址写死
const UPSTREAMS = {
  glm: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
}

const ROLES = ['system', 'user', 'assistant']
const MAX_BODY_BYTES = 100 * 1024
const MAX_MESSAGES = 50
const MAX_TOKENS_LIMIT = 8192
const MAX_RAW_CHARS = 2000
const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/
const KEY_PATTERN = /^[\x21-\x7E]{1,500}$/
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
}

/**
 * @param {number} httpStatus 代理自己返回的 HTTP 状态码
 * @param {'badToken'|'badOrigin'|'rateLimit'|'badKey'|'server'} kind
 * @param {string} raw 原始报错（截断）
 * @param {number} [upstreamStatus] 上游状态码；代理自己的错误不填
 * @param {Record<string, string>} [extraHeaders]
 */
function fail(httpStatus, kind, raw, upstreamStatus, extraHeaders) {
  const body = {
    error: {
      kind,
      status: upstreamStatus ?? httpStatus,
      raw: String(raw).slice(0, MAX_RAW_CHARS),
    },
  }
  return new Response(JSON.stringify(body), {
    status: httpStatus,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  })
}

/** 来源校验：解析成主机名后精确比较，通配符只匹配一级子域名 */
function originAllowed(origin, allowedList) {
  let o
  try {
    o = new URL(origin)
  } catch {
    return false
  }
  if (o.origin === 'null') return false
  for (const entry of allowedList) {
    const star = entry.indexOf('*.')
    if (star === -1) {
      try {
        if (new URL(entry).origin === o.origin) return true
      } catch {
        // 白名单里写错的条目直接忽略
      }
      continue
    }
    const scheme = entry.slice(0, star) // 例如 https://
    const suffix = entry.slice(star + 1) // 例如 .项目名.pages.dev
    if (scheme !== `${o.protocol}//`) continue
    if (!o.host.endsWith(suffix)) continue
    const label = o.host.slice(0, o.host.length - suffix.length)
    if (/^[a-z0-9-]+$/.test(label)) return true
  }
  return false
}

async function sha256(text) {
  const data = new TextEncoder().encode(text)
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data))
}

/** 口令比较：两边各做一次 SHA-256，再逐字节比较，长度一致、用时一致 */
async function tokenMatches(given, expected) {
  const [a, b] = await Promise.all([sha256(given), sha256(expected)])
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

/** 校验并整理请求体。合格返回 { value }，不合格返回 { problem } */
function checkBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { problem: '请求体必须是 JSON 对象' }
  }
  if (
    typeof body.service !== 'string' ||
    !Object.prototype.hasOwnProperty.call(UPSTREAMS, body.service)
  ) {
    return { problem: 'service 不在白名单里（只接受 gemini、glm）' }
  }
  if (typeof body.model !== 'string' || !MODEL_PATTERN.test(body.model)) {
    return { problem: 'model 必须是非空字符串，只能含字母、数字和 . _ : / -，最长 100 个字符' }
  }
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_MESSAGES) {
    return { problem: `messages 必须是数组，长度 1 到 ${MAX_MESSAGES}` }
  }
  const messages = []
  for (let i = 0; i < body.messages.length; i++) {
    const m = body.messages[i]
    if (!m || typeof m !== 'object' || !ROLES.includes(m.role) || typeof m.content !== 'string') {
      return { problem: `messages[${i}] 不合格：role 只能是 system、user、assistant，content 必须是文字` }
    }
    messages.push({ role: m.role, content: m.content })
  }
  let stream = false
  if (body.stream !== undefined) {
    if (typeof body.stream !== 'boolean') return { problem: 'stream 必须是 true 或 false' }
    stream = body.stream
  }
  const value = { model: body.model, messages, stream }
  if (body.max_tokens !== undefined) {
    if (!Number.isInteger(body.max_tokens) || body.max_tokens < 1 || body.max_tokens > MAX_TOKENS_LIMIT) {
      return { problem: `max_tokens 必须是 1 到 ${MAX_TOKENS_LIMIT} 的整数` }
    }
    value.max_tokens = body.max_tokens
  }
  if (body.temperature !== undefined) {
    if (typeof body.temperature !== 'number' || !(body.temperature >= 0 && body.temperature <= 2)) {
      return { problem: 'temperature 必须是 0 到 2 的数字' }
    }
    value.temperature = body.temperature
  }
  return { value, service: body.service }
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') {
    return fail(405, 'server', '只接受 POST 请求', 405, { Allow: 'POST' })
  }

  const missing = ['ACCESS_TOKEN', 'ALLOWED_ORIGINS'].filter((name) => !env[name])
  if (missing.length) {
    return fail(500, 'server', `代理缺少环境变量：${missing.join('、')}`)
  }

  const origin = request.headers.get('Origin') || ''
  const allowedList = String(env.ALLOWED_ORIGINS)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!origin || !originAllowed(origin, allowedList)) {
    return fail(403, 'badOrigin', `来源 ${origin ? origin.slice(0, 200) : '（没有 Origin 头）'} 不在白名单里`)
  }

  const givenToken = request.headers.get('X-Access-Token') || ''
  if (!givenToken || !(await tokenMatches(givenToken, String(env.ACCESS_TOKEN)))) {
    return fail(401, 'badToken', '访问口令不对，或没有提供')
  }

  const key = (request.headers.get('X-Model-Key') || '').trim()
  if (!KEY_PATTERN.test(key)) {
    return fail(400, 'badKey', '缺少模型密钥（X-Model-Key），或其中含有不能放进请求头的字符')
  }

  const declared = Number(request.headers.get('Content-Length'))
  if (declared > MAX_BODY_BYTES) {
    return fail(400, 'badKey', `请求体超过 ${MAX_BODY_BYTES / 1024}KB 上限`)
  }
  const text = await request.text()
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return fail(400, 'badKey', `请求体超过 ${MAX_BODY_BYTES / 1024}KB 上限`)
  }
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return fail(400, 'badKey', '请求体不是有效的 JSON')
  }
  const checked = checkBody(parsed)
  if (checked.problem) return fail(400, 'badKey', checked.problem)

  let upstream
  try {
    upstream = await fetch(UPSTREAMS[checked.service], {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(checked.value),
    })
  } catch (e) {
    return fail(502, 'server', `代理连不上上游服务：${(e && e.message) || String(e)}`)
  }

  if (!upstream.ok) {
    // 原始报错里万一带有密钥，一律抹掉
    const raw = (await upstream.text().catch(() => '')).split(key).join('***')
    if (upstream.status === 429) return fail(429, 'rateLimit', raw, upstream.status)
    if (upstream.status >= 500) return fail(502, 'server', raw, upstream.status)
    return fail(400, 'badKey', raw, upstream.status)
  }

  // 成功：回复原样透传；响应头由代理自己设，不带上游的头
  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': upstream.headers.get('Content-Type') || 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}
