/**
 * 条目流程：录入、去重、调用 AI、状态流转、中断处理、重新生成、删除。
 * 界面只调用这里的函数，不直接拼条目、不直接调用 AI 模块。
 * 数据结构没有变化，所以不升数据库版本。
 */
import {
  deleteEntry,
  findWordEntry,
  getEntriesByStatus,
  getEntry,
  newId,
  putEntry,
  todayLocal,
} from './storage.js'
import {
  AIError,
  SENTENCE_LIMIT,
  explainSentence,
  explainWord,
  getDefaultService,
  getReadiness,
} from './ai.js'

// ───────────────────────── 进行中的请求 ─────────────────────────

/**
 * 进行中的请求。条目只有在这里有记录时，"待解释"才是真的在进行。
 * live.blocks 是已经收到的块（界面用 assembleWord / assembleSentence 拼出来显示）。
 * @type {Map<string, {controller: AbortController, live: {blocks: any[], phase: 'running'|'done'|'failed', error: unknown}}>}
 */
const inFlight = new Map()

/**
 * 最近一次失败的原因（只在本次打开应用期间保留）。
 * @type {Map<string, unknown>}
 */
const lastErrors = new Map()

/** @type {Map<string, Set<() => void>>} */
const listeners = new Map()

function notify(id) {
  for (const key of [id, '*']) {
    const set = listeners.get(key)
    if (set) for (const fn of [...set]) fn()
  }
}

/**
 * 订阅某个条目的变化（有新块、状态变了）。传 '*' 订阅所有条目（记录页列表用）。
 * @param {string} entryId
 * @param {() => void} fn
 * @returns {() => void} 取消订阅
 */
export function subscribe(entryId, fn) {
  if (!listeners.has(entryId)) listeners.set(entryId, new Set())
  listeners.get(entryId).add(fn)
  return () => listeners.get(entryId)?.delete(fn)
}

/** 这个条目的请求是否正在进行 */
export function isRunning(entryId) {
  return inFlight.has(entryId)
}

/** 进行中请求已收到的内容；没有进行中的请求就返回 null */
export function getLive(entryId) {
  const item = inFlight.get(entryId)
  return item ? item.live : null
}

/** 这个条目最近一次失败的原因（AIError 或别的错误）；没有记录返回 null */
export function getFailure(entryId) {
  return lastErrors.get(entryId) ?? null
}

// ───────────────────────── 工具 ─────────────────────────

function tomorrowLocal() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return todayLocal(d)
}

/** 新词解释完成后的复习状态：第 1 级，1 天后到期 */
function newReviewState() {
  return { level: 0, nextDue: tomorrowLocal(), graduated: false }
}

/** 重新生成时用的原句：出处里最新的一条带原句的 */
function latestSentence(entry) {
  const occ = [...(entry.occurrences || [])]
    .sort((a, b) => b.createdAt - a.createdAt)
    .find((o) => o.sentence)
  return occ ? occ.sentence : ''
}

/** 整理出处：没填的字段不写进去 */
function makeOccurrence({ sentence, pageNumber, bookId }) {
  const occ = { bookId: bookId ?? null, createdAt: Date.now() }
  const s = String(sentence || '').trim()
  const p = String(pageNumber || '').trim()
  if (s) occ.sentence = s
  if (p) occ.pageNumber = p
  return occ
}

async function appendOccurrence(entryId, occurrence) {
  const fresh = await getEntry(entryId)
  if (!fresh) return null
  return putEntry({ ...fresh, occurrences: [...(fresh.occurrences || []), occurrence] })
}

// ───────────────────────── 任务：调用 AI 并保存结果 ─────────────────────────

/**
 * 开始（或重新开始）一个条目的解释：状态改成待解释，登记进行中，后台跑请求，不等待结果。
 * @returns {Promise<object|null>} 改成待解释之后的条目；条目不存在返回 null
 */
async function beginJob(entryId) {
  const entry = await getEntry(entryId)
  if (!entry) return null
  const controller = new AbortController()
  const live = { blocks: [], phase: /** @type {'running'|'done'|'failed'} */ ('running'), error: null }
  // 先登记再写库，这样"是否进行中"在任何时刻都和状态一致
  inFlight.set(entryId, { controller, live })
  lastErrors.delete(entryId)
  let pending
  try {
    pending = await putEntry({ ...entry, status: 'pending' })
  } catch (e) {
    inFlight.delete(entryId)
    throw e
  }
  notify(entryId)
  runJob(pending, controller, live) // 不等待
  return pending
}

async function runJob(entry, controller, live) {
  const id = entry.id
  const onBlock = (block) => {
    if (block.t === 'retry') live.blocks = []
    else live.blocks.push(block)
    notify(id)
  }
  try {
    const serviceId = await getDefaultService()
    let patch
    let source
    if (entry.type === 'word') {
      const r = await explainWord({
        word: entry.word,
        sentence: latestSentence(entry),
        serviceId,
        signal: controller.signal,
        onBlock,
      })
      source = r.source
      patch = { lemma: r.lemma, senses: r.senses }
    } else {
      const r = await explainSentence({
        text: entry.original,
        serviceId,
        signal: controller.signal,
        onBlock,
      })
      source = r.source
      patch = { segments: r.segments }
    }
    const fresh = await getEntry(id)
    if (fresh) {
      if (fresh.type === 'word') {
        // 复习进度不动；只有从没解释成功过的词才新建进度
        patch.review = fresh.review || newReviewState()
        patch.phonetic = fresh.phonetic ?? ''
      }
      await putEntry({ ...fresh, ...patch, status: 'explained', source })
    }
    live.phase = 'done'
  } catch (e) {
    live.phase = 'failed'
    live.error = e
    lastErrors.set(id, e)
    try {
      const fresh = await getEntry(id)
      if (fresh) await putEntry({ ...fresh, status: 'failed' })
    } catch (_) {
      /* 存不进去也不再抛，界面按进行中已结束处理 */
    }
  } finally {
    inFlight.delete(id)
    notify(id)
  }
}

// ───────────────────────── 对外：录入 ─────────────────────────

/** 没有网络、没有 key 或访问口令时，不建条目，直接告诉界面 */
async function precheck() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { kind: /** @type {'offline'} */ ('offline') }
  }
  const error = await getReadiness()
  if (error) return { kind: /** @type {'notReady'} */ ('notReady'), error }
  return null
}

/**
 * 录入一个单词或词组。
 * 返回 kind：
 *  empty         什么都没填
 *  offline       没有网络
 *  notReady      没填 key 或访问口令（error 是 AIError）
 *  created       新建了条目，已开始生成
 *  exists        已有这个词且已解释：没有调用 AI，出处已追加（addedDetails 表示这次填了原句或页码）
 *  running       已有这个词且正在生成：直接打开它
 *  regenerating  已有这个词但上次失败：出处已追加，已用最新原句重新生成
 * 除前三种外，返回里都有 entry。
 * @param {{word: string, sentence?: string, pageNumber?: string, bookId?: string|null}} input
 */
export async function submitWord({ word, sentence = '', pageNumber = '', bookId = null }) {
  const w = String(word || '').trim()
  if (!w) return { kind: /** @type {'empty'} */ ('empty') }
  const occurrence = makeOccurrence({ sentence, pageNumber, bookId })

  let existing = await findWordEntry(w)
  if (existing) {
    // 状态是待解释却没有进行中的请求：先当作中断处理
    if (existing.status === 'pending' && !isRunning(existing.id)) {
      existing = (await markInterrupted(existing.id)) || existing
    }
    if (existing.status === 'pending') return { kind: /** @type {'running'} */ ('running'), entry: existing }

    const updated = (await appendOccurrence(existing.id, occurrence)) || existing
    if (existing.status === 'explained') {
      return {
        kind: /** @type {'exists'} */ ('exists'),
        entry: updated,
        addedDetails: Boolean(occurrence.sentence || occurrence.pageNumber),
      }
    }
    // 失败：用最新原句重新生成
    const blocked = await precheck()
    if (blocked) return { ...blocked, entry: updated }
    const entry = (await beginJob(updated.id)) || updated
    return { kind: /** @type {'regenerating'} */ ('regenerating'), entry }
  }

  const blocked = await precheck()
  if (blocked) return blocked
  const created = await putEntry({
    id: newId(),
    type: 'word',
    status: 'pending',
    bookId: bookId ?? null,
    word: w,
    lemma: '',
    occurrences: [occurrence],
    note: '',
    senses: [],
    phonetic: '',
  })
  const entry = (await beginJob(created.id)) || created
  return { kind: /** @type {'created'} */ ('created'), entry }
}

/**
 * 录入一段句子（长文本也走这里）。
 * 返回 kind：empty、tooLong（带 length 和 limit，不发请求）、offline、notReady、created。
 * @param {{text: string, sourceName?: string, pageNumber?: string, bookId?: string|null}} input
 */
export async function submitSentence({ text, sourceName = '', pageNumber = '', bookId = null }) {
  const original = String(text || '')
  if (!original.trim()) return { kind: /** @type {'empty'} */ ('empty') }
  if (original.length > SENTENCE_LIMIT) {
    return { kind: /** @type {'tooLong'} */ ('tooLong'), length: original.length, limit: SENTENCE_LIMIT }
  }
  const blocked = await precheck()
  if (blocked) return blocked

  const record = {
    id: newId(),
    type: /** @type {'sentence'} */ ('sentence'),
    status: /** @type {'pending'} */ ('pending'),
    bookId: bookId ?? null,
    original,
    segments: [],
    linkedWordIds: [],
  }
  const s = String(sourceName || '').trim()
  const p = String(pageNumber || '').trim()
  if (s) record.sourceName = s
  if (p) record.pageNumber = p
  const created = await putEntry(record)
  const entry = (await beginJob(created.id)) || created
  return { kind: /** @type {'created'} */ ('created'), entry }
}

// ───────────────────────── 对外：重新生成、中断、删除 ─────────────────────────

/**
 * 重新生成：整体重来并覆盖这张卡的解释；出处、备注、复习进度、追问消息都不动。
 * 返回 kind：missing、running（已经在生成）、offline、notReady、started。
 * @param {string} entryId
 */
export async function regenerate(entryId) {
  const entry = await getEntry(entryId)
  if (!entry) return { kind: /** @type {'missing'} */ ('missing') }
  if (isRunning(entryId)) return { kind: /** @type {'running'} */ ('running'), entry }
  const blocked = await precheck()
  if (blocked) return { ...blocked, entry }
  const started = await beginJob(entryId)
  return { kind: /** @type {'started'} */ ('started'), entry: started || entry }
}

async function markInterrupted(entryId) {
  const fresh = await getEntry(entryId)
  if (!fresh || fresh.status !== 'pending' || isRunning(entryId)) return fresh
  const updated = await putEntry({ ...fresh, status: 'failed' })
  lastErrors.set(entryId, new AIError('interrupted'))
  notify(entryId)
  return updated
}

/**
 * 把"待解释但没有进行中请求"的条目一律改成失败（原因：生成被中断）。
 * 应用启动时、页面从后台回到前台时各调用一次。
 * @returns {Promise<number>} 改动了多少条
 */
export async function recoverInterrupted() {
  const pending = await getEntriesByStatus('pending')
  let count = 0
  for (const e of pending) {
    if (isRunning(e.id)) continue
    const before = lastErrors.has(e.id)
    await markInterrupted(e.id)
    if (!before && lastErrors.has(e.id)) count++
  }
  return count
}

/**
 * 真删一个条目（含消息、复习日志，写墓碑）。正在进行的请求会先被取消。
 * 二次确认由界面负责。
 * @param {string} entryId
 * @returns {Promise<boolean>}
 */
export async function removeEntry(entryId) {
  const running = inFlight.get(entryId)
  if (running) running.controller.abort()
  const ok = await deleteEntry(entryId)
  lastErrors.delete(entryId)
  notify(entryId)
  return ok
}
