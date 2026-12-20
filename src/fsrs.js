import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import {
  addReviewLog, getEntry, getSetting, newId, putEntry, setSetting, todayLocal,
} from './storage.js'

export const REVIEW_SCHEDULER_CLASSIC = 'classic'
export const REVIEW_SCHEDULER_FSRS = 'fsrs'
export const FSRS_DEFAULT_RETENTION = 0.9
export const FSRS_RETENTION_OPTIONS = [0.85, 0.9, 0.95]

export const FSRS_GRADES = [
  { id: 'again', rating: Rating.Again, labelKey: 'reviewFsrsAgain' },
  { id: 'hard', rating: Rating.Hard, labelKey: 'reviewFsrsHard' },
  { id: 'good', rating: Rating.Good, labelKey: 'reviewFsrsGood' },
  { id: 'easy', rating: Rating.Easy, labelKey: 'reviewFsrsEasy' },
]

const RATING_NAME = {
  [Rating.Again]: 'again',
  [Rating.Hard]: 'hard',
  [Rating.Good]: 'good',
  [Rating.Easy]: 'easy',
}

function reviewNow(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0)
}

function tomorrowNoon(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12, 0, 0, 0)
}

function createScheduler(retention) {
  return fsrs({
    request_retention: retention,
    enable_short_term: false,
    enable_fuzz: false,
    learning_steps: [],
    relearning_steps: [],
  })
}

function hydrateCard(saved, now) {
  if (!saved) return createEmptyCard(now)
  return {
    due: new Date(saved.due),
    stability: Number(saved.stability) || 0,
    difficulty: Number(saved.difficulty) || 0,
    elapsed_days: Number(saved.elapsed_days) || 0,
    scheduled_days: Number(saved.scheduled_days) || 0,
    learning_steps: Number(saved.learning_steps) || 0,
    reps: Number(saved.reps) || 0,
    lapses: Number(saved.lapses) || 0,
    state: Number.isFinite(Number(saved.state)) ? Number(saved.state) : 0,
    ...(saved.last_review ? { last_review: new Date(saved.last_review) } : {}),
  }
}

function serializeCard(card) {
  return {
    due: new Date(card.due).toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? new Date(card.last_review).toISOString() : null,
  }
}

function buildFsrsState(card, lastRating, now) {
  return {
    due: todayLocal(new Date(card.due)),
    card: serializeCard(card),
    lastRating,
    updatedAt: now.getTime(),
  }
}

export async function getReviewSchedule() {
  try {
    const [rawScheduler, rawRetention] = await Promise.all([
      getSetting('reviewScheduler', REVIEW_SCHEDULER_CLASSIC),
      getSetting('fsrsRetention', FSRS_DEFAULT_RETENTION),
    ])
    const scheduler = rawScheduler === REVIEW_SCHEDULER_FSRS
      ? REVIEW_SCHEDULER_FSRS
      : REVIEW_SCHEDULER_CLASSIC
    const n = Number(rawRetention)
    const retention = FSRS_RETENTION_OPTIONS.includes(n) ? n : FSRS_DEFAULT_RETENTION
    return { scheduler, retention }
  } catch (_) {
    return { scheduler: REVIEW_SCHEDULER_CLASSIC, retention: FSRS_DEFAULT_RETENTION }
  }
}

export async function setReviewSchedule({ scheduler, retention }) {
  const safeScheduler = scheduler === REVIEW_SCHEDULER_FSRS
    ? REVIEW_SCHEDULER_FSRS
    : REVIEW_SCHEDULER_CLASSIC
  const n = Number(retention)
  const safeRetention = FSRS_RETENTION_OPTIONS.includes(n) ? n : FSRS_DEFAULT_RETENTION
  await setSetting('reviewScheduler', safeScheduler)
  await setSetting('fsrsRetention', safeRetention)
  return { scheduler: safeScheduler, retention: safeRetention }
}

/** 到期复习：按四键之一真正推进 FSRS 调度。 */
export async function recordFsrsAnswer(entryId, sessionId, grade, retention, currentDate = new Date()) {
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return { missing: true }
  const now = reviewNow(currentDate)
  const card = hydrateCard(entry.fsrs?.card, now)
  const scheduler = createScheduler(retention)
  const result = scheduler.repeat(card, now)[grade]
  const nextDue = todayLocal(new Date(result.card.due))
  const ratingName = RATING_NAME[grade]
  await putEntry({ ...entry, fsrs: buildFsrsState(result.card, ratingName, now) }, { touch: false })
  await addReviewLog({
    entryId,
    mode: 'fsrs',
    result: ratingName,
    rating: grade,
    scheduler: REVIEW_SCHEDULER_FSRS,
    due: nextDue,
    sessionId,
  })
  return { missing: false, due: nextDue, rating: ratingName }
}

/** 手动「不认识」/ FSRS 自由复习评「忘记」：重置为空卡，明天到期。 */
export async function resetFsrsProgress(entryId, currentDate = new Date()) {
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return false
  const now = reviewNow(currentDate)
  const card = createEmptyCard(now)
  card.due = tomorrowNoon(now)
  const state = buildFsrsState(card, 'reset', now)
  await putEntry({ ...entry, fsrs: state }, { touch: false })
  await addReviewLog({
    entryId,
    mode: 'fsrs',
    result: 'reset',
    scheduler: REVIEW_SCHEDULER_FSRS,
    due: state.due,
    sessionId: newId(),
  })
  return true
}

/** FSRS 自由复习：忘记=打回明天重来；其余三键只记日志、不改到期安排。 */
export async function recordFsrsFreeAnswer(entryId, sessionId, grade) {
  const entry = await getEntry(entryId)
  if (!entry || entry.status !== 'explained') return { missing: true }
  const ratingName = RATING_NAME[grade]
  if (grade === Rating.Again) {
    const ok = await resetFsrsProgress(entryId)
    return { missing: !ok, rating: ratingName }
  }
  await addReviewLog({
    entryId,
    mode: 'fsrs',
    result: ratingName,
    rating: grade,
    scheduler: REVIEW_SCHEDULER_FSRS,
    free: true,
    sessionId,
  })
  return { missing: false, rating: ratingName }
}