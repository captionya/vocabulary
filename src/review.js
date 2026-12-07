import { addReviewLog, getEntry, newId, putEntry, todayLocal } from './storage.js'

export const REVIEW_INTERVALS = [1, 2, 4, 7, 15, 30, 60, 120]

function addDays(days) {
  const [year, month, day] = todayLocal().split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + days)
  return todayLocal(date)
}

/** 记录一次到期复习作答；只有完整过关才推进阶梯。 */
export async function recordDueAnswer(entryId, sessionId, result, attempt) {
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return { passed: false, missing: true }

  await addReviewLog({ entryId, mode: 'due', result, sessionId })

  if (result === 'unknown') {
    return { passed: false, attempt: { hadUnknown: true, consecutiveKnown: 0 } }
  }

  const nextAttempt = {
    hadUnknown: Boolean(attempt?.hadUnknown),
    consecutiveKnown: attempt?.hadUnknown ? (attempt.consecutiveKnown || 0) + 1 : 1,
  }
  const passed = !nextAttempt.hadUnknown || nextAttempt.consecutiveKnown >= 2
  if (!passed) return { passed: false, attempt: nextAttempt }

  const currentLevel = Number.isInteger(entry.review?.level) ? entry.review.level : 0
  let review
  if (nextAttempt.hadUnknown) {
    review = { level: 0, nextDue: addDays(REVIEW_INTERVALS[0]), graduated: false }
  } else if (currentLevel >= REVIEW_INTERVALS.length - 1) {
    review = { level: currentLevel, nextDue: null, graduated: true }
  } else {
    const level = currentLevel + 1
    review = { level, nextDue: addDays(REVIEW_INTERVALS[level]), graduated: false }
  }
  await putEntry({ ...entry, review })
  return { passed: true, attempt: null, graduated: review.graduated }
}

/** 手动标记不认识：立即退回第一级，明天到期。 */
export async function resetReviewProgress(entryId) {
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return false
  await addReviewLog({ entryId, mode: 'due', result: 'reset', sessionId: newId() })
  await putEntry({
    ...entry,
    review: { level: 0, nextDue: addDays(REVIEW_INTERVALS[0]), graduated: false },
  })
  return true
}
