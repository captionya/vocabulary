import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { getSetting, setSetting } from './storage.js'
import { getUpcomingDueCounts } from './stats.js'
import { S, fmt } from './strings.js'

export const DEFAULT_REMINDER_TIME = '20:00'
const REMINDER_CHANNEL_ID = 'review-reminder'
const REMINDER_ID_BASE = 7300
const REMINDER_DAYS = 14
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

async function cancelOwnPending() {
  const pending = await LocalNotifications.getPending()
  const mine = (pending.notifications || []).filter(
    (n) => n.id >= REMINDER_ID_BASE && n.id < REMINDER_ID_BASE + REMINDER_DAYS,
  )
  if (mine.length) {
    await LocalNotifications.cancel({ notifications: mine.map((n) => ({ id: n.id })) })
  }
}

async function runReminderSync() {
  if (!canLocalNotify()) return { scheduled: 0 }
  const { enabled, time } = await getReminderSettings()
  await cancelOwnPending()
  if (!enabled) return { scheduled: 0 }

  const permission = await LocalNotifications.checkPermissions()
  if (permission.display !== 'granted') return { scheduled: 0 }

  await LocalNotifications.createChannel({
    id: REMINDER_CHANNEL_ID,
    name: S.reminderChannelName,
    description: S.reminderChannelDesc,
    importance: 3,
    vibration: true,
  })

  const [hour, minute] = time.split(':').map(Number)
  const upcoming = await getUpcomingDueCounts(REMINDER_DAYS)
  const now = Date.now()
  const notifications = []

  for (let i = 0; i < upcoming.length; i++) {
    const { date, count } = upcoming[i]
    if (!count) continue
    const [y, m, d] = date.split('-').map(Number)
    const at = new Date(y, m - 1, d, hour, minute, 0, 0)
    if (at.getTime() <= now) continue
    notifications.push({
      id: REMINDER_ID_BASE + i,
      title: S.reminderNotifTitle,
      body: count === 1 ? S.reminderNotifBodyOne : fmt(S.reminderNotifBody, { n: String(count) }),
      channelId: REMINDER_CHANNEL_ID,
      autoCancel: true,
      isExactNotification: false,
      schedule: { at, allowWhileIdle: true },
      extra: { kind: 'review-reminder' },
    })
  }

  if (notifications.length) await LocalNotifications.schedule({ notifications })
  return { scheduled: notifications.length }
}

let syncChain = Promise.resolve()

export function syncReviewReminders() {
  if (!canLocalNotify()) return Promise.resolve({ scheduled: 0 })
  syncChain = syncChain.catch(() => {}).then(runReminderSync)
  return syncChain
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