import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { getSetting, setSetting } from './storage.js'
import { getUpcomingDueCounts } from './stats.js'
import { S, fmt } from './strings.js'

export const DEFAULT_REMINDER_TIME = '20:00'
const REMINDER_CHANNEL_ID = 'review-reminder'
const REMINDER_ID_BASE = 7300
const REMINDER_ID_SPAN = 64
const REMINDER_DAYS = 30
const TEST_NOTIFICATION_ID = 7399
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function canLocalNotify() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
}

export function normalizeReminderTime(value) {
  return TIME_RE.test(String(value || '')) ? String(value) : DEFAULT_REMINDER_TIME
}

export async function getReminderSettings() {
  try {
    const [enabled, time] = await Promise.all([
      getSetting('reviewReminderEnabled', false),
      getSetting('reviewReminderTime', DEFAULT_REMINDER_TIME),
    ])
    return { enabled: Boolean(enabled), time: normalizeReminderTime(time) }
  } catch (_) {
    return { enabled: false, time: DEFAULT_REMINDER_TIME }
  }
}

export async function setReminderSettings({ enabled, time }) {
  const next = { enabled: Boolean(enabled), time: normalizeReminderTime(time) }
  await setSetting('reviewReminderEnabled', next.enabled)
  await setSetting('reviewReminderTime', next.time)
  return next
}

export async function ensureReminderPermission() {
  if (!canLocalNotify()) return false
  const current = await LocalNotifications.checkPermissions()
  if (current.display === 'granted') return true
  const next = await LocalNotifications.requestPermissions()
  return next.display === 'granted'
}

/* ---------- 日期与 id ---------- */

function pad2(n) {
  return String(n).padStart(2, '0')
}

function epochDayOf(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000)
}

/** 按日期固定通知 id：自有区间 7300..7363，相邻 64 天内不重复。 */
export function reminderIdForDate(dateStr) {
  return REMINDER_ID_BASE + (((epochDayOf(dateStr) % REMINDER_ID_SPAN) + REMINDER_ID_SPAN) % REMINDER_ID_SPAN)
}

function atOfDate(dateStr, time) {
  const [y, m, d] = String(dateStr).split('-').map(Number)
  const [hour, minute] = String(time).split(':').map(Number)
  return new Date(y, m - 1, d, hour, minute, 0, 0)
}

function ymdOf(ms) {
  const date = new Date(ms)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function isReminderId(id) {
  return id >= REMINDER_ID_BASE && id < REMINDER_ID_BASE + REMINDER_ID_SPAN
}

function isOwnId(id) {
  return isReminderId(id) || id === TEST_NOTIFICATION_ID
}

const JAVA_DATE_RE = /^[A-Z][a-z]{2} ([A-Z][a-z]{2}) (\d{1,2}) (\d{2}):(\d{2}):(\d{2}) \S+ (\d{4})$/
const JAVA_MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 }

/**
 * getPending 返回的 schedule.at 可能是 Date、毫秒、ISO 字符串，或安卓桥接把 Date
 * 序列化成 Date.toString()（"Fri Jan 01 20:00:00 CST 2027"，时区缩写 JS 会认错）。
 * 统一成毫秒：Date.toString() 的墙上时间就是设备本地时间，直接按本地时区组装。
 */
function timeOf(value) {
  if (value == null) return NaN
  if (typeof value === 'number') return value
  if (value instanceof Date) return value.getTime()
  const text = String(value)
  const m = JAVA_DATE_RE.exec(text)
  if (m) {
    const month = JAVA_MONTHS[m[1]]
    if (month != null) {
      return new Date(Number(m[7]), month, Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])).getTime()
    }
  }
  return new Date(text).getTime()
}

function errorText(e) {
  return String((e && e.message) || e || '')
}

function emptyResult(status, extra) {
  return {
    status,
    scheduled: 0,
    nextAt: null,
    untilDate: null,
    exact: false,
    quiet: false,
    errorDetail: '',
    ...(extra || {}),
  }
}

/* ---------- 状态广播 ---------- */

let lastStatus = null
const statusListeners = new Set()

function publish(result) {
  lastStatus = result
  for (const fn of statusListeners) {
    try { fn(result) } catch (_) {}
  }
}

export function getLastReminderStatus() {
  return lastStatus
}

/** 订阅最近一次排程结果（模块内缓存，不写 settings）。返回取消订阅函数。 */
export function onReminderStatus(fn) {
  statusListeners.add(fn)
  if (lastStatus) {
    try { fn(lastStatus) } catch (_) {}
  }
  return () => { statusListeners.delete(fn) }
}

/* ---------- 插件小工具 ---------- */

async function getOwnPending(includeTest = false) {
  const pending = await LocalNotifications.getPending()
  return (pending && pending.notifications ? pending.notifications : []).filter(
    (n) => (includeTest ? isOwnId(n.id) : isReminderId(n.id)),
  )
}

/**
 * 读插件里的自有提醒。注意：本插件 getPending 返回的是“保存过的记录”，
 * 已触发但仍留在通知栏的、已取消但还可见的记录也会在里面（schedule.at <= now）。
 * 所以只把未来时刻（at > now）算作真正还没到的提醒。
 */
async function summarizePending() {
  try {
    const now = Date.now()
    const mine = await getOwnPending(false)
    let scheduled = 0
    let nextAt = null
    let untilDate = null
    for (const n of mine) {
      const t = timeOf(n && n.schedule ? n.schedule.at : null)
      if (!Number.isFinite(t) || t <= now) continue
      scheduled += 1
      if (nextAt == null || t < nextAt) nextAt = t
      const ymd = ymdOf(t)
      if (!untilDate || ymd > untilDate) untilDate = ymd
    }
    return { scheduled, nextAt, untilDate }
  } catch (_) {
    return {}
  }
}

async function ensureChannel() {
  await LocalNotifications.createChannel({
    id: REMINDER_CHANNEL_ID,
    name: S.reminderChannelName,
    description: S.reminderChannelDesc,
    importance: 3,
    vibration: true,
  })
}

async function checkExact() {
  try {
    const setting = await LocalNotifications.checkExactNotificationSetting()
    return setting && setting.exact_alarm === 'granted'
  } catch (_) {
    return false
  }
}

/* ---------- 原子重排 ---------- */

async function runReminderSync({ reason = 'auto' } = {}) {
  if (!canLocalNotify()) return emptyResult('web')

  // 1 读设置；未开启 → 取消自有全部 → off
  const settings = await getReminderSettings()
  if (!settings.enabled) {
    try {
      const mine = await getOwnPending(true)
      if (mine.length) {
        await LocalNotifications.cancel({ notifications: mine.map((n) => ({ id: n.id })) })
      }
    } catch (e) {
      return emptyResult('error', { errorDetail: errorText(e) })
    }
    return emptyResult('off')
  }

  // 2 权限；没有权限时不动已排
  let permission
  try {
    permission = await LocalNotifications.checkPermissions()
  } catch (e) {
    return emptyResult('error', { errorDetail: errorText(e) })
  }
  if (!permission || permission.display !== 'granted') {
    return emptyResult('no_permission', await summarizePending())
  }

  // 3 通知渠道
  try {
    await ensureChannel()
  } catch (e) {
    return emptyResult('error', { errorDetail: errorText(e) })
  }
  let channel = null
  try {
    const list = await LocalNotifications.listChannels()
    channel = ((list && list.channels) || []).find((c) => c.id === REMINDER_CHANNEL_ID) || null
  } catch (_) {
    channel = null
  }
  const importance = channel ? Number(channel.importance) : 3
  if (importance === 0) {
    return emptyResult('channel_blocked', await summarizePending())
  }
  const quiet = importance >= 1 && importance <= 2

  // 4 准时闹钟：只在已授权时传 true，绝不无条件打开系统授权页
  const exact = await checkExact()

  // 5 纯数据计划（此时不取消任何东西）
  let upcoming
  try {
    upcoming = await getUpcomingDueCounts(REMINDER_DAYS)
  } catch (e) {
    return emptyResult('error', { exact, quiet, errorDetail: errorText(e) })
  }

  const now = Date.now()
  const time = settings.time
  const plan = []
  let cum = 0
  for (let i = 0; i < upcoming.length; i++) {
    const item = upcoming[i]
    cum += Number(item && item.count) || 0
    if (cum <= 0) continue
    const at = atOfDate(item.date, time)
    if (at.getTime() <= now) continue
    plan.push({ date: item.date, count: cum, at, id: reminderIdForDate(item.date) })
  }

  const todayItem = upcoming[0] || null
  const todayDate = todayItem ? todayItem.date : null
  const todayCum = todayItem ? (Number(todayItem.count) || 0) : 0
  const todayId = todayDate ? reminderIdForDate(todayDate) : null
  const todayAt = todayDate ? atOfDate(todayDate, time).getTime() : NaN

  let pendingBefore = []
  try {
    pendingBefore = await getOwnPending(false)
  } catch (_) {
    pendingBefore = []
  }

  // 6 先排新计划（同 id 覆盖）；失败保留旧通知
  let warning = false
  if (plan.length) {
    try {
      const result = await LocalNotifications.schedule({
        notifications: plan.map((item) => ({
          id: item.id,
          title: S.reminderNotifTitle,
          body: item.count === 1
            ? S.reminderNotifBodyOne
            : fmt(S.reminderNotifBody, { n: String(item.count) }),
          channelId: REMINDER_CHANNEL_ID,
          autoCancel: true,
          isExactNotification: exact,
          schedule: { at: item.at, allowWhileIdle: true },
          extra: { kind: 'review-reminder' },
        })),
      })
      warning = Boolean(result && result.warning)
    } catch (e) {
      return emptyResult('error', {
        exact,
        quiet,
        errorDetail: errorText(e),
        ...(await summarizePending()),
      })
    }
  }

  // 7 取消不在新计划里的自有 id；正在延迟中的今天提醒保留（保存设置除外）
  const planIds = new Set(plan.map((item) => item.id))
  let keepToday = false
  if (reason !== 'save' && todayId != null && todayAt <= now && todayCum > 0) {
    const todayPending = pendingBefore.find((n) => n.id === todayId)
    if (todayPending) {
      const pendingAt = timeOf(todayPending.schedule ? todayPending.schedule.at : null)
      if (!Number.isFinite(pendingAt) || pendingAt <= now) keepToday = true
    }
  }
  const stale = pendingBefore.filter(
    (n) => isReminderId(n.id) && !planIds.has(n.id) && !(keepToday && n.id === todayId),
  )
  if (stale.length) {
    try {
      await LocalNotifications.cancel({ notifications: stale.map((n) => ({ id: n.id })) })
    } catch (e) {
      return emptyResult('error', {
        exact,
        quiet,
        errorDetail: errorText(e),
        ...(await summarizePending()),
      })
    }
  }

  // 8 用 pending 复核实际条数：只数未来时刻的（插件会把已触发的记录也留在列表里）
  const pendingAfter = await getOwnPending(false).catch(() => [])
  let scheduled = 0
  for (const n of pendingAfter) {
    const t = timeOf(n && n.schedule ? n.schedule.at : null)
    if (Number.isFinite(t)) {
      if (t > now) scheduled += 1
    } else if (planIds.has(n.id)) {
      scheduled += 1
    }
  }
  const effectiveExact = exact && !warning

  let status
  if (!plan.length && !keepToday) status = 'no_due'
  else status = effectiveExact ? 'ok' : 'ok_inexact'

  // 下次提醒以未来计划为准；只有保留的今天延迟项而没有任何未来计划时才指向今天
  let nextAt = null
  let untilDate = null
  if (plan.length) {
    nextAt = plan[0].at.getTime()
    untilDate = plan[plan.length - 1].date
  } else if (keepToday) {
    nextAt = todayAt
    untilDate = todayDate
  }

  return { status, scheduled, nextAt, untilDate, exact: effectiveExact, quiet, errorDetail: '' }
}

let syncChain = Promise.resolve()

export function syncReviewReminders(options = {}) {
  if (!canLocalNotify()) return Promise.resolve(emptyResult('web'))
  const opts = { reason: 'auto', ...(options || {}) }
  syncChain = syncChain
    .catch(() => {})
    .then(() => runReminderSync(opts).catch((e) => emptyResult('error', { errorDetail: errorText(e) })))
    .then((result) => {
      publish(result)
      return result
    })
  return syncChain
}

/* ---------- 测试通知与准时授权 ---------- */

export async function sendTestReminder() {
  if (!canLocalNotify()) return { ok: false, reason: 'web' }
  let permission
  try {
    permission = await LocalNotifications.checkPermissions()
  } catch (_) {
    permission = null
  }
  if (!permission || permission.display !== 'granted') return { ok: false, reason: 'no_permission' }
  try { await ensureChannel() } catch (_) {}
  const exact = await checkExact()
  const at = new Date(Date.now() + 60 * 1000)
  await LocalNotifications.schedule({
    notifications: [{
      id: TEST_NOTIFICATION_ID,
      title: S.reminderTestTitle,
      body: S.reminderTestBody,
      channelId: REMINDER_CHANNEL_ID,
      autoCancel: true,
      isExactNotification: exact,
      schedule: { at, allowWhileIdle: true },
      extra: { kind: 'review-reminder-test' },
    }],
  })
  return { ok: true, at }
}

/** 仅由弹窗里的“允许准时提醒”按钮调用：打开系统授权页后重新同步。 */
export async function requestExactPermission() {
  if (!canLocalNotify()) return emptyResult('web')
  try {
    await LocalNotifications.changeExactNotificationSetting()
  } catch (_) {}
  return syncReviewReminders({ reason: 'exact' })
}

export async function listenReminderTap(onOpenReview) {
  if (!canLocalNotify()) return () => {}
  const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    if (event?.notification?.extra?.kind === 'review-reminder') onOpenReview?.()
  })
  return () => {
    try { handle.remove() } catch (_) {}
  }
}
