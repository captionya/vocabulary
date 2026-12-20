import { addReviewLog, getEntry, getReviewLogs, newId, putEntry, todayLocal } from './storage.js'
import { getReviewSchedule, resetFsrsProgress } from './fsrs.js'

export const REVIEW_INTERVALS = [1, 2, 4, 7, 15, 30, 60, 120]

function addDaysFrom(dateValue, days) {
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return todayLocal()
  date.setDate(date.getDate() + days)
  return todayLocal(date)
}

/** 只根据完整过关记录和 reset 重建复习进度；unknown/单次 known 不推进阶梯。 */
export async function rebuildReviewProgress(entryId) {
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return null
  const logs = (await getReviewLogs(entryId)).filter((log) => log.mode === 'due')
  if (!logs.length) return entry.review || null

  let level = 0
  let graduated = false
  let nextDue = addDaysFrom(entry.source?.generatedAt || entry.createdAt || Date.now(), REVIEW_INTERVALS[0])
  let activeSession = null
  let hadUnknown = false
  let consecutiveKnown = 0
  let sessionPassed = false

  for (const log of logs) {
    if (log.result === 'reset') {
      level = 0
      graduated = false
      nextDue = addDaysFrom(log.time, REVIEW_INTERVALS[0])
      activeSession = null
      hadUnknown = false
      consecutiveKnown = 0
      sessionPassed = false
      continue
    }
    if (log.sessionId !== activeSession) {
      activeSession = log.sessionId
      hadUnknown = false
      consecutiveKnown = 0
      sessionPassed = false
    }
    if (sessionPassed) continue
    if (log.result === 'unknown') {
      hadUnknown = true
      consecutiveKnown = 0
      continue
    }
    if (log.result !== 'known') continue
    consecutiveKnown = hadUnknown ? consecutiveKnown + 1 : 1
    const passed = !hadUnknown || consecutiveKnown >= 2
    if (!passed) continue

    sessionPassed = true
    if (hadUnknown) {
      level = 0
      graduated = false
      nextDue = addDaysFrom(log.time, REVIEW_INTERVALS[0])
    } else if (level >= REVIEW_INTERVALS.length - 1) {
      graduated = true
      nextDue = null
    } else {
      level += 1
      graduated = false
      nextDue = addDaysFrom(log.time, REVIEW_INTERVALS[level])
    }
  }

  const review = { level, nextDue, graduated }
  await putEntry({ ...entry, review }, { touch: false })
  return review
}

/**
 * 纯函数：计算一次认识/不认识后的会话状态。
 * 与原到期复习判断保持一致。
 */
export function nextAttempt(result, attempt) {
  const next = result === 'unknown'
    ? { hadUnknown: true, consecutiveKnown: 0 }
    : {
        hadUnknown: Boolean(attempt?.hadUnknown),
        consecutiveKnown: attempt?.hadUnknown ? (attempt.consecutiveKnown || 0) + 1 : 1,
      }
  const passed = result === 'known' && (!next.hadUnknown || next.consecutiveKnown >= 2)
  return { passed, attempt: passed ? null : next }
}

/** 记录一次到期复习作答；只有完整过关才推进阶梯。 */
export async function recordDueAnswer(entryId, sessionId, result, attempt) {
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return { passed: false, attempt: null, missing: true }

  await addReviewLog({ entryId, mode: 'due', result, sessionId })
  const outcome = nextAttempt(result, attempt)
  await rebuildReviewProgress(entryId)
  return outcome
}

/** 自由复习答认识只写日志不动进度；答不认识同样打回第一级。 */
export async function recordFreeAnswer(entryId, sessionId, result, attempt) {
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return { passed: false, attempt: null, missing: true }
  await addReviewLog({ entryId, mode: 'free', result, sessionId })
  if (result === 'unknown') {
    await addReviewLog({ entryId, mode: 'due', result: 'reset', sessionId: newId() })
    await rebuildReviewProgress(entryId)
  }
  return nextAttempt(result, attempt)
}

/** 手动标记不认识：立即退回第一级，明天到期。 */
export async function resetReviewProgress(entryId) {
  const { scheduler } = await getReviewSchedule()
  if (scheduler === 'fsrs') return resetFsrsProgress(entryId)
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return false
  await addReviewLog({ entryId, mode: 'due', result: 'reset', sessionId: newId() })
  await rebuildReviewProgress(entryId)
  return true
}
