/**
 * AI 模块（硬规则 1）：所有和 AI 模型有关的东西都放在这里。
 * 包含：服务清单、型号名、默认服务、代理请求、测试连接、
 * 提示词、流式读取、行式 JSON 解析、完整性检查、解释单词、解释句子。
 * 追问（对话）在 M2 加入。
 */
import { getSecret, getSetting, setSetting } from './storage.js'

/**
 * 服务清单。defaultModel 只是预填的型号名，用户可以在设置页改。
 * @type {{id: string, name: string, defaultModel: string}[]}
 */
export const SERVICES = [
  { id: 'glm', name: 'GLM', defaultModel: 'glm-4.5-flash' },
  { id: 'gemini', name: 'Gemini', defaultModel: 'gemini-3.6-flash' },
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

/** 长文本上限（字数）。超出时界面提示，不发请求 */
export const SENTENCE_LIMIT = 5000

/** 提示词版本，写进条目的"解释来源"。改了提示词就改这里 */
export const PROMPT_VERSIONS = { word: 'w1', sentence: 's1' }

/**
 * 句子分段方式：
 *  'verbatim'  AI 返回"原文片段 + 简化版"，程序拼接核对（规格硬规则 11）
 *  'numbered'  退路：程序按换行拆段，AI 按编号只返回简化版
 * 实测句子校验两个模型都不稳时，把这里改成 'numbered'。
 * @type {'verbatim'|'numbered'}
 */
const SENTENCE_MODE = 'verbatim'

/** 流式回复中途超过这么久没有收到任何数据，就当作中断 */
const STREAM_IDLE_MS = 90000
const MAX_TOKENS = 8192

function modelNameSetting(serviceId) {
  return `modelName.${serviceId}`
}

/** @returns {{id: string, name: string, defaultModel: string}|undefined} */
export function getService(serviceId) {
  return SERVICES.find((s) => s.id === serviceId)
}

/**
 * kind：
 *  noKey        这个服务还没有填密钥
 *  noToken      还没有填访问口令
 *  network      网络不通（请求没有到达代理、超时、或流中途断开）
 *  badToken     访问口令错误
 *  badOrigin    访问来源不在代理的白名单里
 *  rateLimit    请求太频繁或额度用完（上游 429）
 *  badKey       密钥或型号设置有误（其余 4xx，含代理判定的请求格式错误）
 *  server       代理或服务出问题（5xx，或代理没有返回预期的 JSON）
 *  format       模型返回的内容没通过完整性检查（已自动重试过一次）
 *  interrupted  生成被中断（应用被切走、关闭后重新打开）
 */
export class AIError extends Error {
  /**
   * @param {'noKey'|'noToken'|'network'|'badToken'|'badOrigin'|'rateLimit'|'badKey'|'server'|'format'|'interrupted'} kind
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

/**
 * 当前默认服务能不能发请求：没填 key 或访问口令时返回对应的 AIError，可以用就返回 null。
 * 界面在建条目之前先问一下，避免产生一条注定失败的条目。
 * @returns {Promise<AIError|null>}
 */
export async function getReadiness() {
  const serviceId = await getDefaultService()
  if (!(await getSecret(keySecretName(serviceId)))) return new AIError('noKey')
  if (!(await getSecret(ACCESS_TOKEN_SECRET))) return new AIError('noToken')
  return null
}

/** @param {unknown} e */
function describeFetchError(e) {
  const err = /** @type {any} */ (e)
  if (err && err.name === 'AbortError') return '请求超时或被中断'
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
 * @param {string} serviceId
 * @param {{messages: {role: string, content: string}[], stream?: boolean, max_tokens?: number, temperature?: number}} payload
 * @param {AbortSignal} [signal]
 * @returns {Promise<Response>}
 */
export async function requestProxy(serviceId, payload, signal) {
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

// ───────────────────────── 提示词 ─────────────────────────
// 每个模型一份提示词。目前两份内容相同；某个模型格式不稳时，只改它自己那份，并升 PROMPT_VERSIONS。

const WORD_PROMPT = `You are the engine behind an English vocabulary learning tool. The learner is a Chinese speaker reading English books.

Output format: JSON Lines only. Every line is one complete JSON object on a single line. No markdown, no code fences, no text outside the JSON lines.

Lines, in this order:
{"t":"word","word":"<the word or phrase exactly as given>","lemma":"<its base form>"}
{"t":"sense","i":1,"en":"<definition>","zh":"<Chinese translation of the definition>"}
{"t":"example","i":1,"en":"<example sentence>","zh":"<Chinese translation of the example>"}
Put 1 to 2 example lines right after each sense line (use the same i as the sense), then the next sense line, and so on.
{"t":"end"}

Rules:
- Definitions: learner's-dictionary style, simple English, one short sentence.
- Examples: natural English, 8 to 20 words each.
- Chinese: a faithful translation of the English only. Do not add, remove or explain anything.
- If a context sentence is given: the first sense must be the meaning used in that sentence, then at most 2 further common senses. If no context sentence is given: give the 2 or 3 most common senses.
- If the input is a phrase, idiom or phrasal verb, explain it as a whole, not word by word.
- Never invent meanings. If the input is not a real English word or phrase, output a single sense whose en says it is not a standard English word (naming the likely intended word if obvious), with one example using the likely intended word.
- Every line must be valid JSON: escape any double quote inside a string.`

const SENTENCE_PROMPT = `You are the engine behind an English reading tool. The learner is a Chinese speaker reading English books.

Task: rewrite the user's text in simpler English without changing its meaning.

Output format: JSON Lines only. Every line is one complete JSON object on a single line. No markdown, no code fences, no text outside the JSON lines.

Lines, in this order:
{"t":"seg","original":"<an exact piece of the user's text>","simple":"<simpler English version of that piece>"}
One seg line per piece, in order.
{"t":"end"}

Rules:
- Split the text into pieces by meaning: a short text is a single piece; a longer text is split at natural breaks (usually paragraphs or groups of related sentences).
- "original" must be copied exactly from the user's text: every character, including punctuation, curly quotes, dashes and ellipses, unchanged. Never correct, normalize or shorten it. All "original" values together, in order, must reproduce the whole text with nothing skipped, repeated or reordered.
- "simple": plain, easy English with the same meaning. Keep the order of ideas. Add no interpretation, no commentary, no translation, and leave nothing out.
- Every line must be valid JSON: escape any double quote inside a string.`

const SENTENCE_NUMBERED_PROMPT = `You are the engine behind an English reading tool. The learner is a Chinese speaker reading English books.

Task: rewrite each numbered piece of text in simpler English without changing its meaning.

Output format: JSON Lines only. Every line is one complete JSON object on a single line. No markdown, no code fences, no text outside the JSON lines.

Lines, in this order:
{"t":"seg","i":1,"simple":"<simpler English version of piece 1>"}
One seg line per numbered piece, in order, using the piece's number as i.
{"t":"end"}

Rules:
- "simple": plain, easy English with the same meaning. Keep the order of ideas. Add no interpretation, no commentary, no translation, and leave nothing out.
- Do not merge or split pieces. Do not repeat the original text.
- Every line must be valid JSON: escape any double quote inside a string.`

/** @type {Record<string, string>} */
const WORD_PROMPTS = { glm: WORD_PROMPT, gemini: WORD_PROMPT }
/** @type {Record<string, string>} */
const SENTENCE_PROMPTS = { glm: SENTENCE_PROMPT, gemini: SENTENCE_PROMPT }
/** @type {Record<string, string>} */
const SENTENCE_NUMBERED_PROMPTS = { glm: SENTENCE_NUMBERED_PROMPT, gemini: SENTENCE_NUMBERED_PROMPT }

// ───────────────────────── 流式读取与行式 JSON 解析 ─────────────────────────

/**
 * 解析一行：解析不了就返回 null（规格：解析不了的行忽略）。
 * @param {string} line
 */
function parseJsonLine(line) {
  let s = line.trim()
  if (!s || s.startsWith('```')) return null
  if (!s.startsWith('{')) {
    const a = s.indexOf('{')
    const b = s.lastIndexOf('}')
    if (a < 0 || b < a) return null
    s = s.slice(a, b + 1)
  }
  try {
    const o = JSON.parse(s)
    return o && typeof o === 'object' && typeof o.t === 'string' ? o : null
  } catch {
    return null
  }
}

/** @param {unknown} v */
function str(v) {
  return typeof v === 'string' ? v.trim() : ''
}

/**
 * 把解析出的对象整理成干净的块；字段不合格就返回 null（等于忽略这一行）。
 * @param {any} o
 * @returns {{t: string, [k: string]: any}|null}
 */
function cleanBlock(o) {
  if (!o) return null
  switch (o.t) {
    case 'word':
      return str(o.word) ? { t: 'word', word: str(o.word), lemma: str(o.lemma) } : null
    case 'sense':
      return str(o.en) && str(o.zh)
        ? { t: 'sense', i: Number(o.i) || 0, en: str(o.en), zh: str(o.zh) }
        : null
    case 'example':
      return str(o.en) && str(o.zh)
        ? { t: 'example', i: Number(o.i) || 0, en: str(o.en), zh: str(o.zh) }
        : null
    case 'seg':
      return str(o.simple)
        ? {
            t: 'seg',
            original: typeof o.original === 'string' ? o.original : '',
            i: Number(o.i) || 0,
            simple: str(o.simple),
          }
        : null
    case 'end':
      return { t: 'end' }
    default:
      return null
  }
}

/**
 * 向代理发一个流式请求，把模型输出按行交给 onLine，返回模型输出的全文。
 * 流中途断开、超过 STREAM_IDLE_MS 没有数据，都抛 network 错误；不重试。
 * @param {string} serviceId
 * @param {{role: string, content: string}[]} messages
 * @param {{temperature: number, signal?: AbortSignal, onLine: (line: string) => void}} options
 * @returns {Promise<string>}
 */
async function streamLines(serviceId, messages, { temperature, signal, onLine }) {
  const controller = new AbortController()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', () => controller.abort(), { once: true })
  }
  let timedOut = false
  /** @type {any} */
  let idle = null
  const arm = () => {
    clearTimeout(idle)
    idle = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, STREAM_IDLE_MS)
  }
  const idleError = () =>
    new AIError('network', `${STREAM_IDLE_MS / 1000} 秒没有收到数据，已中断`)

  arm()
  let raw = ''
  try {
    let res
    try {
      res = await requestProxy(
        serviceId,
        { messages, stream: true, max_tokens: MAX_TOKENS, temperature },
        controller.signal
      )
    } catch (e) {
      if (timedOut && e instanceof AIError && e.kind === 'network') throw idleError()
      throw e
    }
    if (!res.body) throw new AIError('server', '代理没有返回数据流')

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let sse = '' // 还没凑成完整一行的 SSE 数据
    let text = '' // 还没凑成完整一行的模型输出

    const pushText = (piece) => {
      raw += piece
      text += piece
      const lines = text.split('\n')
      text = lines.pop() ?? ''
      for (const line of lines) onLine(line)
    }
    const handleSseLine = (line) => {
      const s = line.trim()
      if (!s.startsWith('data:')) return
      const data = s.slice(5).trim()
      if (!data || data === '[DONE]') return
      let j
      try {
        j = JSON.parse(data)
      } catch {
        return
      }
      if (j && j.error) {
        throw new AIError('server', `上游在流中返回了错误\n${JSON.stringify(j.error).slice(0, 500)}`)
      }
      const piece = j && j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content
      if (typeof piece === 'string' && piece) pushText(piece)
    }

    for (;;) {
      let chunk
      try {
        chunk = await reader.read()
      } catch (e) {
        if (timedOut) throw idleError()
        throw new AIError('network', describeFetchError(e))
      }
      arm()
      if (chunk.done) break
      sse += decoder.decode(chunk.value, { stream: true })
      const lines = sse.split('\n')
      sse = lines.pop() ?? ''
      for (const line of lines) handleSseLine(line)
    }
    sse += decoder.decode()
    if (sse) handleSseLine(sse)
    if (text) onLine(text)
    return raw
  } finally {
    clearTimeout(idle)
  }
}

/**
 * 发请求、解析、检查；只有完整性检查不通过时才自动重试一次，再不行抛 format。
 * 网络中断、限流、4xx、5xx 一律直接抛，不重试。
 * @param {object} p
 * @param {string} p.serviceId
 * @param {{role: string, content: string}[]} p.messages
 * @param {number} p.temperature
 * @param {AbortSignal} [p.signal]
 * @param {(block: any) => void} p.onBlock 每解析出一块就调用；重试前会收到 { t: 'retry' }
 * @param {(blocks: any[]) => string|null} p.accept 完整性检查，通过返回 null，否则返回原因
 * @param {(block: any) => any} [p.normalize]
 */
async function generate({ serviceId, messages, temperature, signal, onBlock, accept, normalize }) {
  /** @type {AIError|null} */
  let lastProblem = null
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) onBlock({ t: 'retry' })
    /** @type {any[]} */
    const blocks = []
    const raw = await streamLines(serviceId, messages, {
      temperature,
      signal,
      onLine(line) {
        let block = cleanBlock(parseJsonLine(line))
        if (block && normalize) block = normalize(block)
        if (!block) return
        blocks.push(block)
        onBlock(block)
      },
    })
    const problem = accept(blocks)
    if (!problem) return blocks
    lastProblem = new AIError('format', `${problem}\n--- 模型原始输出 ---\n${raw.slice(0, 3000)}`)
  }
  throw lastProblem
}

// ───────────────────────── 把块拼成结果 ─────────────────────────

/**
 * 把单词的块拼起来（流式展示和最终保存共用，对不完整的块也能用）。
 * @param {any[]} blocks
 * @returns {{word: string, lemma: string, senses: {definition: {en: string, zh: string}, examples: {en: string, zh: string}[]}[], ended: boolean}}
 */
export function assembleWord(blocks) {
  const out = { word: '', lemma: '', senses: /** @type {any[]} */ ([]), ended: false }
  const marks = []
  for (const b of blocks) {
    if (b.t === 'word') {
      out.word = b.word
      out.lemma = b.lemma
    } else if (b.t === 'sense') {
      out.senses.push({ definition: { en: b.en, zh: b.zh }, examples: [] })
      marks.push(b.i)
    } else if (b.t === 'example') {
      let idx = marks.indexOf(b.i)
      if (idx < 0) idx = out.senses.length - 1
      if (idx >= 0) out.senses[idx].examples.push({ en: b.en, zh: b.zh })
    } else if (b.t === 'end') {
      out.ended = true
    }
  }
  return out
}

/**
 * 把句子的块拼起来。
 * @param {any[]} blocks
 * @returns {{segments: {original: string, simplified: string}[], ended: boolean}}
 */
export function assembleSentence(blocks) {
  const out = { segments: /** @type {any[]} */ ([]), ended: false }
  for (const b of blocks) {
    if (b.t === 'seg') out.segments.push({ original: b.original, simplified: b.simple })
    else if (b.t === 'end') out.ended = true
  }
  return out
}

// ───────────────────────── 完整性检查 ─────────────────────────

/** @param {any[]} blocks @returns {string|null} */
function checkWord(blocks) {
  const w = assembleWord(blocks)
  if (!w.word) return '缺少单词行'
  if (w.senses.length === 0) return '没有义项'
  for (let i = 0; i < w.senses.length; i++) {
    if (w.senses[i].examples.length === 0) return `第 ${i + 1} 个义项没有例句`
  }
  if (!w.ended) return '缺少结束标记（输出可能被截断）'
  return null
}

function stripSpace(s) {
  return String(s).replace(/\s+/g, '')
}

function firstDiff(expected, actual) {
  let i = 0
  while (i < expected.length && i < actual.length && expected[i] === actual[i]) i++
  const clip = (s) => s.slice(Math.max(0, i - 15), i + 25)
  return (
    `拼接结果与原文在第 ${i + 1} 个字符处开始不一致（去掉空白后计）\n` +
    `原文：…${clip(expected)}…\n拼接：…${clip(actual)}…`
  )
}

/**
 * @param {string} original
 * @returns {(blocks: any[]) => string|null}
 */
function checkSentenceVerbatim(original) {
  return (blocks) => {
    const s = assembleSentence(blocks)
    if (s.segments.length === 0) return '没有任何分段'
    if (!s.ended) return '缺少结束标记（输出可能被截断）'
    const joined = stripSpace(s.segments.map((x) => x.original).join(''))
    const expected = stripSpace(original)
    if (joined !== expected) return firstDiff(expected, joined)
    return null
  }
}

/**
 * @param {number} count
 * @returns {(blocks: any[]) => string|null}
 */
function checkSentenceNumbered(count) {
  return (blocks) => {
    const segs = blocks.filter((b) => b.t === 'seg')
    if (segs.length === 0) return '没有任何分段'
    if (!blocks.some((b) => b.t === 'end')) return '缺少结束标记（输出可能被截断）'
    if (segs.length !== count) return `应有 ${count} 段，实际返回 ${segs.length} 段`
    for (let i = 0; i < segs.length; i++) {
      if (segs[i].i !== i + 1) return `第 ${i + 1} 段的编号不对（返回了 ${segs[i].i}）`
    }
    return null
  }
}

// ───────────────────────── 对外入口：解释单词、解释句子 ─────────────────────────

/**
 * 解释单词（或词组）。流式：每解析出一块就调用 onBlock。
 * 完整性检查通过才返回；失败抛 AIError。
 * @param {object} p
 * @param {string} p.word
 * @param {string} [p.sentence] 原句（选填）
 * @param {string} p.serviceId
 * @param {AbortSignal} [p.signal]
 * @param {(block: any) => void} [p.onBlock]
 * @returns {Promise<{lemma: string, senses: any[], source: {service: string, model: string, generatedAt: number, promptVersion: string}}>}
 */
export async function explainWord({ word, sentence = '', serviceId, signal, onBlock = () => {} }) {
  const system = WORD_PROMPTS[serviceId] || WORD_PROMPT
  const user = sentence ? `Word: ${word}\nContext sentence: ${sentence}` : `Word: ${word}`
  const blocks = await generate({
    serviceId,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.2,
    signal,
    onBlock,
    accept: checkWord,
  })
  const w = assembleWord(blocks)
  return {
    lemma: w.lemma,
    senses: w.senses,
    source: {
      service: serviceId,
      model: await getModelName(serviceId),
      generatedAt: Date.now(),
      promptVersion: PROMPT_VERSIONS.word,
    },
  }
}

/**
 * 解释句子（简化改写）。一次请求发出，AI 按意思分段。
 * 流式：每解析出一块就调用 onBlock（块里已带 original）。
 * @param {object} p
 * @param {string} p.text
 * @param {string} p.serviceId
 * @param {AbortSignal} [p.signal]
 * @param {(block: any) => void} [p.onBlock]
 * @returns {Promise<{segments: {original: string, simplified: string}[], source: {service: string, model: string, generatedAt: number, promptVersion: string}}>}
 */
export async function explainSentence({ text, serviceId, signal, onBlock = () => {} }) {
  const original = String(text)
  let messages
  let accept
  let normalize
  if (SENTENCE_MODE === 'numbered') {
    const pieces = original
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
    messages = [
      { role: 'system', content: SENTENCE_NUMBERED_PROMPTS[serviceId] || SENTENCE_NUMBERED_PROMPT },
      { role: 'user', content: pieces.map((p, i) => `${i + 1}. ${p}`).join('\n') },
    ]
    accept = checkSentenceNumbered(pieces.length)
    normalize = (b) => {
      if (b.t !== 'seg') return b
      if (b.i < 1 || b.i > pieces.length) return null
      return { ...b, original: pieces[b.i - 1] }
    }
  } else {
    messages = [
      { role: 'system', content: SENTENCE_PROMPTS[serviceId] || SENTENCE_PROMPT },
      { role: 'user', content: original },
    ]
    accept = checkSentenceVerbatim(original)
  }
  const blocks = await generate({
    serviceId,
    messages,
    temperature: 0,
    signal,
    onBlock,
    accept,
    normalize,
  })
  return {
    segments: assembleSentence(blocks).segments,
    source: {
      service: serviceId,
      model: await getModelName(serviceId),
      generatedAt: Date.now(),
      promptVersion: PROMPT_VERSIONS.sentence,
    },
  }
}
