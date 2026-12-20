import { useEffect, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import {
  FSRS_DEFAULT_RETENTION, FSRS_RETENTION_OPTIONS,
  getReviewSchedule, setReviewSchedule,
} from './fsrs.js'
import { Modal } from './Modal.jsx'
import { ErrorLine } from './Dialog.jsx'
import { toUiError } from './uiError.js'
import { ChevronIcon, CloseIcon, ReviewIcon, StatsIcon } from './Icons.jsx'
import { ReminderSettings } from './ReminderSettings.jsx'
import { Stats } from './Stats.jsx'

const SCHEDULERS = [
  { id: 'classic', title: S.reviewSchedulerClassic, desc: S.reviewSchedulerClassicDesc },
  { id: 'fsrs', title: S.reviewSchedulerFsrs, desc: S.reviewSchedulerFsrsDesc },
]

export function ReviewSettings({ onChanged }) {
  const [current, setCurrent] = useState(null)
  const [open, setOpen] = useState(false)
  const [draftScheduler, setDraftScheduler] = useState('classic')
  const [draftRetention, setDraftRetention] = useState(FSRS_DEFAULT_RETENTION)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [statsOpen, setStatsOpen] = useState(false)

  useEffect(() => {
    let alive = true
    getReviewSchedule()
      .then((value) => { if (alive) setCurrent(value) })
      .catch(() => { if (alive) setCurrent({ scheduler: 'classic', retention: FSRS_DEFAULT_RETENTION }) })
    return () => { alive = false }
  }, [])

  function openDialog() {
    const value = current || { scheduler: 'classic', retention: FSRS_DEFAULT_RETENTION }
    setDraftScheduler(value.scheduler)
    setDraftRetention(value.retention)
    setError(null)
    setOpen(true)
  }

  function closeDialog() {
    if (busy) return
    setOpen(false)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      const next = await setReviewSchedule({ scheduler: draftScheduler, retention: draftRetention })
      setCurrent(next)
      setOpen(false)
      onChanged?.()
    } catch (e) {
      setError(toUiError(e, S.secretFailed))
    }
    setBusy(false)
  }

  const currentValue = current?.scheduler === 'fsrs'
    ? fmt(S.reviewSchedulerFsrsValue, { n: String(Math.round(current.retention * 100)) })
    : S.reviewSchedulerClassic

  return (
    <>
      <div class="section-title">{S.sectionReview}</div>
      <div class="group group--icons">
        <button type="button" class="row row--tap" aria-label={S.reviewSchedulerRow} onClick={openDialog}>
          <span class="row__icon" aria-hidden="true"><ReviewIcon /></span>
          <span class="row__main"><span>{S.reviewSchedulerRow}</span></span>
          <span class="row__value">{currentValue}<ChevronIcon /></span>
        </button>
        <ReminderSettings onChanged={onChanged} />
        <button type="button" class="row row--tap" aria-label={S.statsRow} onClick={() => setStatsOpen(true)}>
          <span class="row__icon" aria-hidden="true"><StatsIcon /></span>
          <span class="row__main"><span>{S.statsRow}</span></span>
          <span class="row__value"><ChevronIcon /></span>
        </button>
      </div>

      {open && (
        <Modal onClose={closeDialog}>
          <section class="dialog review-scheduler" role="dialog" aria-modal="true" aria-labelledby="review-scheduler-title">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={closeDialog}><CloseIcon /></button>
            <h2 class="dialog__title" id="review-scheduler-title">{S.reviewSchedulerTitle}</h2>

            <div class="review-scheduler__options" role="radiogroup" aria-label={S.reviewSchedulerTitle}>
              {SCHEDULERS.map((opt) => {
                const active = draftScheduler === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    class={active ? 'review-scheduler__option is-active' : 'review-scheduler__option'}
                    onClick={() => { setDraftScheduler(opt.id); setError(null) }}
                  >
                    <span class="review-scheduler__radio" aria-hidden="true" />
                    <span class="review-scheduler__main">
                      <span class="review-scheduler__name">{opt.title}</span>
                      <span class="review-scheduler__desc">{opt.desc}</span>
                    </span>
                  </button>
                )
              })}
            </div>

            {draftScheduler === 'fsrs' && (
              <div class="review-scheduler__retention">
                <div class="review-scheduler__label">{S.reviewRetentionLabel}</div>
                <div class="review-scheduler__retentions" role="radiogroup" aria-label={S.reviewRetentionLabel}>
                  {FSRS_RETENTION_OPTIONS.map((value) => {
                    const active = draftRetention === value
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        class={active ? 'review-scheduler__retention-btn is-active' : 'review-scheduler__retention-btn'}
                        onClick={() => setDraftRetention(value)}
                      >
                        {Math.round(value * 100)}%
                      </button>
                    )
                  })}
                </div>
                <div class="review-scheduler__hint">{S.reviewRetentionHint}</div>
              </div>
            )}

            <div class="review-scheduler__note">{S.reviewSchedulerNote}</div>
            <ErrorLine error={error} />
            <div class="review-scheduler__footer">
              <button type="button" class="icon-btn icon-btn--text" disabled={busy} onClick={closeDialog}>{S.cancel}</button>
              <button type="button" class="icon-btn icon-btn--primary" disabled={busy} onClick={save}>{S.save}</button>
            </div>
          </section>
        </Modal>
      )}

      {statsOpen && <Stats onClose={() => setStatsOpen(false)} />}
    </>
  )
}