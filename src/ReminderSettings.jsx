import { useEffect, useRef, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { Modal } from './Modal.jsx'
import { ErrorLine } from './Dialog.jsx'
import { toUiError } from './uiError.js'
import { BellIcon, ChevronIcon, CloseIcon } from './Icons.jsx'
import {
  DEFAULT_REMINDER_TIME, canLocalNotify, ensureReminderPermission,
  getReminderSettings, normalizeReminderTime, onReminderStatus, requestExactPermission,
  sendTestReminder, setReminderSettings, syncReviewReminders,
} from './reminder.js'

const TIME_PRESETS = ['08:00', '12:30', '20:00', '22:00']
const TEST_COOLDOWN_MS = 60 * 1000

function pad2(n) {
  return String(n).padStart(2, '0')
}

function ymdKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function nextText(nextAt) {
  if (!nextAt) return ''
  const at = new Date(nextAt)
  const time = `${pad2(at.getHours())}:${pad2(at.getMinutes())}`
  const now = new Date()
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const key = ymdKey(at)
  if (key === ymdKey(now)) return fmt(S.reminderNextToday, { time })
  if (key === ymdKey(tomorrow)) return fmt(S.reminderNextTomorrow, { time })
  return fmt(S.reminderNextDate, { date: fmt(S.statsDateMd, { m: at.getMonth() + 1, d: at.getDate() }), time })
}

function statusView(status) {
  if (!status) return null
  let tone = 'ok'
  let main = ''
  let meta = ''
  let quietLine = ''
  let action = null

  switch (status.status) {
    case 'ok':
      tone = 'ok'
      main = nextText(status.nextAt)
      action = { label: S.reminderTest, kind: 'test' }
      break
    case 'ok_inexact':
      tone = 'warn'
      main = S.reminderInexact
      action = { label: S.reminderAllowExact, kind: 'exact' }
      break
    case 'no_due':
      tone = 'warn'
      main = S.reminderNoDue
      action = { label: S.reminderTest, kind: 'test' }
      break
    case 'no_permission':
      tone = 'bad'
      main = S.reminderNoPermission
      action = { label: S.reminderAskPermission, kind: 'permission' }
      break
    case 'channel_blocked':
      tone = 'bad'
      main = S.reminderChannelBlocked
      action = { label: S.reminderShowSteps, kind: 'help' }
      break
    case 'error':
      tone = 'bad'
      main = S.reminderScheduleFailed
      action = { label: S.reminderRetry, kind: 'retry' }
      break
    default:
      return null
  }

  if (status.quiet) {
    quietLine = S.reminderChannelQuiet
    if (status.status === 'ok' || status.status === 'ok_inexact' || status.status === 'no_due') {
      action = { label: S.reminderShowSteps, kind: 'help' }
    }
  }

  if (status.status === 'error') {
    meta = status.errorDetail || ''
  } else if (status.scheduled > 0 && status.untilDate) {
    const [, month, day] = String(status.untilDate).split('-').map(Number)
    meta = fmt(S.reminderScheduledMeta, { n: status.scheduled, date: fmt(S.statsDateMd, { m: month, d: day }) })
  }

  return { tone, main, meta, quietLine, action }
}

function rowState(status, current) {
  if (status && status.status) {
    switch (status.status) {
      case 'off':
        return { text: S.reminderOff, danger: false }
      case 'ok':
        return { text: fmt(S.reminderOnValue, { time: current?.time || DEFAULT_REMINDER_TIME }), danger: false }
      case 'ok_inexact':
        return { text: fmt(S.reminderOnInexact, { time: current?.time || DEFAULT_REMINDER_TIME }), danger: false }
      case 'no_due':
        return { text: S.reminderNoDueShort, danger: false }
      case 'no_permission':
        return { text: S.reminderNeedPermission, danger: true }
      case 'channel_blocked':
        return { text: S.reminderChannelOff, danger: true }
      case 'error':
        return { text: S.reminderFailed, danger: true }
      default:
        break
    }
  }
  if (!current) return { text: '', danger: false }
  return current.enabled
    ? { text: fmt(S.reminderOnValue, { time: current.time }), danger: false }
    : { text: S.reminderOff, danger: false }
}

export function ReminderSettings({ onChanged }) {
  const [current, setCurrent] = useState(null)
  const [open, setOpen] = useState(false)
  const [draftEnabled, setDraftEnabled] = useState(false)
  const [draftTime, setDraftTime] = useState(DEFAULT_REMINDER_TIME)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const [status, setStatus] = useState(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [testCooling, setTestCooling] = useState(false)
  const helpRef = useRef(null)
  const testTimer = useRef(null)
  const native = canLocalNotify()

  useEffect(() => {
    let alive = true
    getReminderSettings()
      .then((value) => { if (alive) setCurrent(value) })
      .catch(() => { if (alive) setCurrent({ enabled: false, time: DEFAULT_REMINDER_TIME }) })
    const off = onReminderStatus((value) => { if (alive) setStatus(value) })
    if (native) syncReviewReminders({ reason: 'mount' }).catch(() => {})
    return () => {
      alive = false
      off()
      if (testTimer.current) clearTimeout(testTimer.current)
    }
  }, [])

  function openDialog() {
    const value = current || { enabled: false, time: DEFAULT_REMINDER_TIME }
    setDraftEnabled(value.enabled)
    setDraftTime(value.time)
    setError(null)
    setSaved(false)
    setHelpOpen(false)
    setOpen(true)
    if (native) syncReviewReminders({ reason: 'open' }).catch(() => {})
  }

  function closeDialog() {
    if (!busy) setOpen(false)
  }

  function changeEnabled(next) {
    setDraftEnabled(next)
    setError(null)
    setSaved(false)
  }

  function changeTime(next) {
    setDraftTime(next)
    setError(null)
    setSaved(false)
  }

  async function save() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      if (!native) {
        setOpen(false)
        return
      }
      if (!draftEnabled) {
        const next = await setReminderSettings({ enabled: false, time: draftTime })
        setCurrent(next)
        await syncReviewReminders({ reason: 'save' })
        setOpen(false)
        onChanged?.()
        return
      }
      const granted = await ensureReminderPermission()
      if (!granted) {
        setError({ text: S.reminderPermissionDenied, detail: '' })
        setHelpOpen(true)
        return
      }
      const next = await setReminderSettings({ enabled: true, time: normalizeReminderTime(draftTime) })
      setCurrent(next)
      setDraftTime(next.time)
      await syncReviewReminders({ reason: 'save' })
      setSaved(true)
      onChanged?.()
    } catch (e) {
      const ui = toUiError(e, S.secretFailed)
      setError(ui)
      setStatus((prev) => ({ ...(prev || {}), status: 'error', errorDetail: ui.detail || ui.text }))
    } finally {
      setBusy(false)
    }
  }

  function showHelp() {
    setHelpOpen(true)
    if (helpRef.current && typeof helpRef.current.scrollIntoView === 'function') {
      helpRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }

  async function runAction(kind) {
    if (kind === 'help') {
      showHelp()
      return
    }
    if (kind === 'test') {
      if (testCooling) return
      setBusy(true)
      try {
        const result = await sendTestReminder()
        if (!result || !result.ok) {
          if (result && result.reason === 'no_permission') {
            setError({ text: S.reminderNoPermission, detail: '' })
            await syncReviewReminders({ reason: 'test' })
          }
          return
        }
        setTestCooling(true)
        if (testTimer.current) clearTimeout(testTimer.current)
        testTimer.current = setTimeout(() => {
          setTestCooling(false)
          testTimer.current = null
        }, TEST_COOLDOWN_MS)
      } catch (e) {
        setError(toUiError(e, S.reminderScheduleFailed))
      } finally {
        setBusy(false)
      }
      return
    }
    setBusy(true)
    try {
      if (kind === 'exact') {
        await requestExactPermission()
      } else if (kind === 'retry') {
        await syncReviewReminders({ reason: 'retry' })
      } else if (kind === 'permission') {
        const granted = await ensureReminderPermission()
        if (granted) {
          setError(null)
          await syncReviewReminders({ reason: 'permission' })
        } else {
          setError({ text: S.reminderPermissionDenied, detail: '' })
          showHelp()
        }
      }
    } catch (_) {
      // 状态由下一次 onReminderStatus 推送刷新
    } finally {
      setBusy(false)
    }
  }

  const row = native
    ? rowState(status, current)
    : { text: current ? S.reminderWebValue : '', danger: false }
  const ariaLabel = row.text ? fmt(S.reminderRowAria, { value: row.text }) : S.reminderRow
  const view = native && status ? statusView(status) : null
  const showCard = Boolean(view && draftEnabled)

  return (
    <>
      <button type="button" class="row row--tap" aria-label={ariaLabel} onClick={openDialog}>
        <span class="row__icon" aria-hidden="true"><BellIcon /></span>
        <span class="row__main"><span>{S.reminderRow}</span></span>
        <span class={row.danger ? 'row__value is-danger' : 'row__value'}>{row.text}<ChevronIcon /></span>
      </button>

      {open && (
        <Modal onClose={closeDialog}>
          <section class="dialog review-reminder" role="dialog" aria-modal="true" aria-labelledby="review-reminder-title">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} disabled={busy} onClick={closeDialog}><CloseIcon /></button>
            <h2 class="dialog__title" id="review-reminder-title">{S.reminderTitle}</h2>

            {!native ? (
              <div class="reminder-web-note">{S.reminderWebNote}</div>
            ) : (
              <>
                <div class="reminder-card">
                  <div class="reminder-row">
                    <span class="reminder-row__label">{S.reminderEnableLabel}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draftEnabled}
                      aria-label={S.reminderEnableLabel}
                      class="reminder-toggle"
                      onClick={() => changeEnabled(!draftEnabled)}
                    >
                      <span class="reminder-toggle__dot" />
                    </button>
                  </div>
                  {draftEnabled && (
                    <div class="reminder-time-block">
                      <div class="reminder-presets" role="radiogroup" aria-label={S.reminderTimeLabel}>
                        {TIME_PRESETS.map((t) => (
                          <button
                            key={t}
                            type="button"
                            role="radio"
                            aria-checked={draftTime === t}
                            class={draftTime === t ? 'review-scheduler__retention-btn is-active' : 'review-scheduler__retention-btn'}
                            onClick={() => changeTime(t)}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <div class="reminder-row">
                        <span class="reminder-row__label">{S.reminderOtherTime}</span>
                        <input
                          type="time"
                          class="reminder-time"
                          value={draftTime}
                          aria-label={S.reminderOtherTime}
                          onInput={(event) => changeTime(event.currentTarget.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {showCard && (
                  <div class="reminder-status" data-tone={view.tone} role="status" aria-live="polite">
                    <div class="reminder-status__head">
                      <span class="reminder-status__dot" aria-hidden="true" />
                      <span class="reminder-status__main">{view.main}</span>
                    </div>
                    {view.quietLine && <div class="reminder-status__extra">{view.quietLine}</div>}
                    {view.meta && <div class="reminder-status__meta">{view.meta}</div>}
                    {view.action && (
                      <button
                        type="button"
                        class="reminder-status__action"
                        disabled={busy || (view.action.kind === 'test' && testCooling)}
                        onClick={() => runAction(view.action.kind)}
                      >
                        {view.action.label}
                      </button>
                    )}
                    {testCooling && <div class="reminder-status__note">{S.reminderTestQueued}</div>}
                  </div>
                )}

                <div class="reminder-hint">{S.reminderHint}</div>

                <details
                  class="reminder-help"
                  ref={helpRef}
                  open={helpOpen}
                  onToggle={(event) => setHelpOpen(event.currentTarget.open)}
                >
                  <summary>{S.reminderHelpTitle}</summary>
                  <ol>
                    <li>{S.reminderHelp1}</li>
                    <li>{S.reminderHelp2}</li>
                    <li>{S.reminderHelp3}</li>
                    <li>{S.reminderHelp4}</li>
                  </ol>
                </details>
              </>
            )}

            <ErrorLine error={error} />
            <div class="review-scheduler__footer">
              {native ? (
                saved ? (
                  <button type="button" class="icon-btn icon-btn--primary" disabled={busy} onClick={closeDialog}>{S.reminderDone}</button>
                ) : (
                  <>
                    <button type="button" class="icon-btn icon-btn--text" disabled={busy} onClick={closeDialog}>{S.cancel}</button>
                    <button type="button" class="icon-btn icon-btn--primary" disabled={busy} onClick={save}>{S.save}</button>
                  </>
                )
              ) : (
                <button type="button" class="icon-btn icon-btn--primary" onClick={closeDialog}>{S.close}</button>
              )}
            </div>
          </section>
        </Modal>
      )}
    </>
  )
}
