import { useEffect, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { Modal } from './Modal.jsx'
import { ErrorLine } from './Dialog.jsx'
import { toUiError } from './uiError.js'
import { BellIcon, ChevronIcon, CloseIcon } from './Icons.jsx'
import {
  DEFAULT_REMINDER_TIME, canLocalNotify, ensureReminderPermission,
  getReminderSettings, setReminderSettings, syncReviewReminders,
} from './reminder.js'

export function ReminderSettings({ onChanged }) {
  const [current, setCurrent] = useState(null)
  const [open, setOpen] = useState(false)
  const [draftEnabled, setDraftEnabled] = useState(false)
  const [draftTime, setDraftTime] = useState(DEFAULT_REMINDER_TIME)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const native = canLocalNotify()

  useEffect(() => {
    let alive = true
    getReminderSettings()
      .then((value) => { if (alive) setCurrent(value) })
      .catch(() => { if (alive) setCurrent({ enabled: false, time: DEFAULT_REMINDER_TIME }) })
    return () => { alive = false }
  }, [])

  function openDialog() {
    const value = current || { enabled: false, time: DEFAULT_REMINDER_TIME }
    setDraftEnabled(value.enabled)
    setDraftTime(value.time)
    setError(null)
    setOpen(true)
  }

  function closeDialog() {
    if (!busy) setOpen(false)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      if (!native) {
        setOpen(false)
        return
      }
      if (draftEnabled) {
        const granted = await ensureReminderPermission()
        if (!granted) {
          setError({ text: S.reminderPermissionDenied, detail: '' })
          return
        }
      }
      await setReminderSettings({ enabled: draftEnabled, time: draftTime })
      await syncReviewReminders()
      setCurrent(await getReminderSettings())
      setOpen(false)
      onChanged?.()
    } catch (e) {
      setError(toUiError(e, S.secretFailed))
    } finally {
      setBusy(false)
    }
  }

  const value = current
    ? (native
        ? (current.enabled ? fmt(S.reminderOnValue, { time: current.time }) : S.reminderOff)
        : S.reminderWebValue)
    : ''

  return (
    <>
      <button type="button" class="row row--tap" aria-label={S.reminderRow} onClick={openDialog}>
        <span class="row__icon" aria-hidden="true"><BellIcon /></span>
        <span class="row__main"><span>{S.reminderRow}</span></span>
        <span class="row__value">{value}<ChevronIcon /></span>
      </button>

      {open && (
        <Modal onClose={closeDialog}>
          <section class="dialog review-reminder" role="dialog" aria-modal="true" aria-labelledby="review-reminder-title">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={closeDialog}><CloseIcon /></button>
            <h2 class="dialog__title" id="review-reminder-title">{S.reminderTitle}</h2>

            {!native ? (
              <div class="reminder-web-note">{S.reminderWebNote}</div>
            ) : (
              <>
                <div class="reminder-row">
                  <span class="reminder-row__label">{S.reminderEnableLabel}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftEnabled}
                    aria-label={S.reminderEnableLabel}
                    class="reminder-toggle"
                    onClick={() => { setDraftEnabled((v) => !v); setError(null) }}
                  >
                    <span class="reminder-toggle__dot" />
                  </button>
                </div>
                <div class="reminder-row">
                  <span class="reminder-row__label">{S.reminderTimeLabel}</span>
                  <input
                    type="time"
                    class="reminder-time"
                    value={draftTime}
                    disabled={!draftEnabled}
                    aria-label={S.reminderTimeLabel}
                    onInput={(event) => setDraftTime(event.currentTarget.value)}
                  />
                </div>
                <div class="reminder-hint">{S.reminderHint}</div>
              </>
            )}

            <ErrorLine error={error} />
            <div class="review-scheduler__footer">
              {native ? (
                <>
                  <button type="button" class="icon-btn icon-btn--text" disabled={busy} onClick={closeDialog}>{S.cancel}</button>
                  <button type="button" class="icon-btn icon-btn--primary" disabled={busy} onClick={save}>{S.save}</button>
                </>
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