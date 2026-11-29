/**
 * AI 模块（硬规则 1）：所有和 AI 模型有关的东西都放在这里。
 * 目前有：服务清单、型号名、默认服务、代理请求、测试连接。
 * 提示词、结果解析在 M1 加入。
 */
import { getSecret, getSetting, setSetting } from './storage.js'

/**
 * 服务清单。defaultModel 只是预填的型号名，用户可以在设置页改。
 * @type {{id: string, name: string, defaultModel: string}[]}
 */
export const SERVICES = [
  { id: 'glm', name: 'GLM', defaultModel: 'glm-4.5-flash' },
  { id: 'gemini', name: 'Gemini', defaultModel: 'gemini-2.5-flash' },
]

/** 代理访问口令在 secrets 表里的名字 */
export const ACCESS_TOKEN_SECRET = 'accessToken'

/** 某个服务的 key 在 secrets 表里的名字 */
export function keySecretName(serviceId) {
  return `key.${serviceId}`
}

const DEFAULT_SERVICE_SETTING = 'defaultService'
const PROXY_PATH = '/api/chat'
const TEST_TIMEOUT_MS = 30000
const HEADER_SAFE = /^[\x21-\x7E]+$/
const PROXY_KINDS = ['badToken', 'badOrigin', 'rateLimit', 'badKey', 'server']

function modelNameSetting(serviceId) {
  return `modelName.${serviceId}`
}

/** @returns {{id: string, name: string, defaultModel: string}|undefined} */
export function getService(serviceId) {
  return SERVICES.find((s) => s.id === serviceId)
}

/**
 * kind：
 *  noKey      这个服务还没有填密钥
 *  noToken    还没有填访问口令
 *  network    网络不通（请求没有到达代理，或超时）
 *  badToken   访问口令错误
 *  badOrigin  访问来源不在代理的白名单里
 *  rateLimit  请求太频繁或额度用完（上游 429）
 *  badKey     密钥或型号设置有误（其余 4xx，含代理判定的请求格式错误）
 *  server     代理或服务出问题（5xx，或代理没有返回预期的 JSON）
 */
export class AIError extends Error {
  /**
   * @param {'noKey'|'noToken'|'network'|'badToken'|'badOrigin'|'rateLimit'|'badKey'|'server'} kind
   * @param {string} [detail]
   */
  constructor(kind, detail = '') {
    super(kind)
    this.name = 'AIError'
    this.kind = kind
    this.detail = detail
  }
}

/** 当前默认服务的编号；没设置过就是清单里的第一个（GLM） */
export async function getDefaultService() {
  const id = await getSetting(DEFAULT_SERVICE_SETTING)
  return getService(id) ? id : SERVICES[0].id
}

export function setDefaultService(serviceId) {
  if (!getService(serviceId)) throw new Error(`未知的服务：${serviceId}`)
  return setSetting(DEFAULT_SERVICE_SETTING, serviceId)
}

/** 某个服务当前使用的型号名；没改过就是预填的默认值 */
export async function getModelName(serviceId) {
  const saved = await getSetting(modelNameSetting(serviceId))
  return saved || getService(serviceId).defaultModel
}

/**
 * 保存型号名。去掉首尾空格；留空就恢复成默认值。
 * @returns {Promise<string>} 实际保存的型号名
 */
export async function setModelName(serviceId, name) {
  const value = String(name || '').trim() || getService(serviceId).defaultModel
  await setSetting(modelNameSetting(serviceId), value)
  return value
}

/** @param {unknown} e */
function describeFetchError(e) {
  const err = /** @type {any} */ (e)
  if (err && err.name === 'AbortError') return '请求超时（30 秒没有响应）'
  return `${(err && err.name) || 'Error'}: ${(err && err.message) || String(e)}`
}

/**
 * 把代理返回的失败响应转成 AIError。
 * 代理的失败格式：{ error: { kind, status, raw } }。
 * 不是这个格式（例如代理没部署，请求落到了页面本身）一律算 server。
 * @param {Response} res
 */
async function errorFromResponse(res) {
  const text = await res.text().catch(() => '')
  try {
    const body = JSON.parse(text)
    const info = body && body.error
    if (info && PROXY_KINDS.includes(info.kind)) {
      return new AIError(info.kind, `HTTP ${info.status ?? res.status}\n${String(info.raw ?? '')}`)
    }
  } catch {
    // 不是 JSON，走下面的兜底
  }
  return new AIError(
    'server',
    `HTTP ${res.status}（代理没有返回预期的 JSON）\n${text.slice(0, 500)}`
  )
}

/**
 * 向代理发一个请求。成功返回 Response（调用方自己读内容或流），失败抛 AIError。
 * 目前只被测试连接使用；M1 起会被解释、追问使用。
 * @param {string} serviceId
 * @param {{messages: {role: string, content: string}[], stream?: boolean, max_tokens?: number, temperature?: number}} payload
 * @param {AbortSignal} [signal]
 * @returns {Promise<Response>}
 */
async function requestProxy(serviceId, payload, signal) {
  const rawKey = await getSecret(keySecretName(serviceId))
  if (!rawKey) throw new AIError('noKey')
  const rawToken = await getSecret(ACCESS_TOKEN_SECRET)
  if (!rawToken) throw new AIError('noToken')

  // 请求头只能放可见 ASCII 字符。含空格、换行、中文的值会让浏览器直接报错，
  // 那样会被误当成"网络不通"，所以先在这里点明。
  const key = String(rawKey).trim()
  const token = String(rawToken).trim()
  if (!HEADER_SAFE.test(key)) {
    throw new AIError('badKey', '已保存的密钥里含有空格、换行或中文等字符，无法放进请求头')
  }
  if (!HEADER_SAFE.test(token)) {
    throw new AIError('badToken', '已保存的访问口令里含有空格、换行或中文等字符，无法放进请求头')
  }

  const model = await getModelName(serviceId)
  let res
  try {
    res = await fetch(PROXY_PATH, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Access-Token': token,
        'X-Model-Key': key,
      },
      body: JSON.stringify({ service: serviceId, model, ...payload }),
      signal,
    })
  } catch (e) {
    throw new AIError('network', describeFetchError(e))
  }
  if (!res.ok) throw await errorFromResponse(res)
  return res
}

/**
 * 测试连接：发一个极小的非流式请求，返回 200 且是 JSON 就算成功，不检查回复内容。
 * 失败抛 AIError。
 */
export async function testConnection(serviceId) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS)
  try {
    const res = await requestProxy(
      serviceId,
      { messages: [{ role: 'user', content: 'ping' }], stream: false, max_tokens: 16 },
      controller.signal
    )
    const text = await res.text()
    try {
      JSON.parse(text)
    } catch {
      throw new AIError('server', `HTTP ${res.status}（返回的不是 JSON）\n${text.slice(0, 500)}`)
    }
  } catch (e) {
    if (e instanceof AIError) throw e
    throw new AIError('network', describeFetchError(e))
  } finally {
    clearTimeout(timer)
  }
}
