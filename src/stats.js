import { getAllEntries, getAllReviewLogs, todayLocal } from './storage.js'
import { getReviewSchedule } from './fsrs.js'
import { effectiveDueOf } from './schedule.js'

export const STATS_WEEKS = 20
export const STATS_DAILY_GOAL = 10

function parseYmd(value) {
  const [y, m, d] = String(value).split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0, 0)
}

export function shiftYmd(value, delta) {
  const date = parseYmd(value)
  date.setDate(date.getDate() + delta)
  return todayLocal(date)
}

function mondayOf(value) {
  const date = parseYmd(value)
  const dow = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - dow)
  return todayLocal(date)
}

/** 每天按 entryId 去重后的词数：Map<'YYYY-MM-DD', number> */
export function buildDailyCounts(logs) {
  const byDate = new Map()
  for (const log of logs || []) {
    if (!log || !log.entryId || !Number.isFinite(Number(log.time))) continue
    const date = todayLocal(new Date(Number(log.time)))
    let set = byDate.get(date)
    if (!set) {
      set = new Set()
      byDate.set(date, set)
    }
    set.add(log.entryId)
  }
  const counts = new Map()
  for (const [date, set] of byDate) counts.set(date, set.size)
  return counts
}

export function computeStreaks(counts, today) {
  const active = [...counts.keys()].filter((d) => (counts.get(d) || 0) > 0 && d <= today).sort()
  if (!active.length) return { current: 0, longest: 0 }
  let longest = 1
  let run = 1
  for (let i = 1; i < active.length; i++) {
    if (active[i] === shiftYmd(active[i - 1], 1)) run += 1
    else run = 1
    if (run > longest) longest = run
  }
  const has = new Set(active)
  const yesterday = shiftYmd(today, -1)
  let cursor = has.has(today) ? today : (has.has(yesterday) ? yesterday : null)
  let current = 0
  while (cursor && has.has(cursor)) {
    current += 1
    cursor = shiftYmd(cursor, -1)
  }
  return { current, longest }
}

export function heatLevel(count, goal = STATS_DAILY_GOAL) {
  if (count <= 0) return 0
  if (count * 2 < goal) return 1
  if (count < goal) return 2
  if (count * 2 < goal * 3) return 3
  return 4
}

export function buildHeatmap(counts, today, weeks = STATS_WEEKS, goal = STATS_DAILY_GOAL) {
  const start = shiftYmd(mondayOf(today), -(weeks - 1) * 7)
  const cells = []
  const months = []
  let lastMonth = null
  for (let col = 0; col < weeks; col++) {
    for (let row = 0; row < 7; row++) {
      const date = shiftYmd(start, col * 7 + row)
      const future = date > today
      const count = future ? 0 : (counts.get(date) || 0)
      const level = future ? -1 : heatLevel(count, goal)
      cells.push({ date, col, row, count, level, future })
    }
    const month = Number(shiftYmd(start, col * 7).slice(5, 7))
    if (month !== lastMonth) {
      months.push({ col, label: `${month}月`, end: col >= weeks - 2 })
      lastMonth = month
    }
  }
  return { weeks, start, end: shiftYmd(start, weeks * 7 - 1), cells, months }
}

export function buildUpcomingDue(entries, scheduler, today, days = 7) {
  const result = []
  const index = new Map()
  for (let i = 0; i < days; i++) {
    const date = shiftYmd(today, i)
    index.set(date, i)
    result.push({ date, count: 0 })
  }
  for (const entry of entries || []) {
    const due = effectiveDueOf(entry, scheduler)
    if (!due) continue
    if (due <= today) result[0].count += 1
    else if (index.has(due)) result[index.get(due)].count += 1
  }
  return result
}

export async function loadStats(now = new Date()) {
  const today = todayLocal(now)
  const [logs, entries, schedule] = await Promise.all([
    getAllReviewLogs(), getAllEntries(), getReviewSchedule(),
  ])
  const counts = buildDailyCounts(logs)
  const heatmap = buildHeatmap(counts, today, STATS_WEEKS, STATS_DAILY_GOAL)
  const streaks = computeStreaks(counts, today)
  let totalCount = 0
  for (const n of counts.values()) totalCount += n
  return {
    today,
    todayCount: counts.get(today) || 0,
    totalCount,
    currentStreak: streaks.current,
    longestStreak: streaks.longest,
    heatmap,
    forecast: buildUpcomingDue(entries, schedule.scheduler, today, 7),
  }
}

/** 供提醒模块使用：从今天起未来 days 天每天的到期数（逾期计入今天）。 */
export async function getUpcomingDueCounts(days = 7, now = new Date()) {
  const today = todayLocal(now)
  const [entries, schedule] = await Promise.all([getAllEntries(), getReviewSchedule()])
  return buildUpcomingDue(entries, schedule.scheduler, today, days)
}