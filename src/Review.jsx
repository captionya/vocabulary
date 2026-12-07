import { useState } from 'preact/hooks'
import { Markdown } from './Markdown.jsx'
import { getEntriesDue, newId, todayLocal } from './storage.js'
import { recordDueAnswer, resetReviewProgress } from './review.js'
import { S } from './strings.js'
import './review.css'

export function Review({ dueCount, onClose, onOpenChat, onChanged }) {
  const [phase, setPhase] = useState('intro')
  const [queue, setQueue] = useState([])
  const [current, setCurrent] = useState(null)
  const [attempts, setAttempts] = useState({})
  const [sessionId, setSessionId] = useState('')
  const [passed, setPassed] = useState(0)
  const [total, setTotal] = useState(dueCount)
  const [resetNotice, setResetNotice] = useState('')
  const [remaining, setRemaining] = useState(0)

  async function start() {
    const rows = await getEntriesDue(todayLocal())
    const ordered = rows.sort((a, b) => (a.review?.nextDue || '').localeCompare(b.review?.nextDue || '') || (a.createdAt || 0) - (b.createdAt || 0))
    setTotal(ordered.length)
    setPassed(0)
    setAttempts({})
    setSessionId(newId())
    setQueue(ordered.slice(1))
    setCurrent(ordered[0] || null)
    setPhase(ordered.length ? 'front' : 'finish')
  }

  async function choose(result) {
    if (!current) return
    const previous = attempts[current.id] || { hadUnknown: false, consecutiveKnown: 0 }
    const outcome = await recordDueAnswer(current.id, sessionId, result, previous)
    if (outcome.missing) return
    if (outcome.passed) {
      setPassed((n) => n + 1)
      setAttempts((all) => { const next = { ...all }; delete next[current.id]; return next })
    } else {
      setAttempts((all) => ({ ...all, [current.id]: outcome.attempt }))
      if (result === 'unknown' || outcome.attempt?.hadUnknown) {
        setQueue((items) => {
          const rest = items.filter((item) => item.id !== current.id)
          const onlyUnknownLeft = rest.length > 0 && rest.every((item) => attempts[item.id]?.hadUnknown)
          const insertAt = onlyUnknownLeft ? 0 : Math.min(3, rest.length)
          rest.splice(insertAt, 0, current)
          return rest
        })
      }
    }
    setResetNotice('')
    setPhase('definition')
    onChanged?.()
  }

  async function markUnknown() {
    if (!current) return
    const ok = await resetReviewProgress(current.id)
    if (!ok) return
    setAttempts((all) => { const next = { ...all }; delete next[current.id]; return next })
    setQueue((items) => items.filter((item) => item.id !== current.id))
    setResetNotice(S.reviewResetNotice)
    onChanged?.()
  }

  async function next() {
    if (queue.length) {
      setCurrent(queue[0])
      setQueue((items) => items.slice(1))
      setPhase('front')
      setResetNotice('')
      return
    }
    const rows = await getEntriesDue(todayLocal())
    setRemaining(rows.length)
    setCurrent(null)
    setPhase('finish')
    onChanged?.()
  }

  const progress = total ? Math.min(100, (passed / total) * 100) : 0

  return (
    <div class="review-screen">
      <div class="review-header">
        <button type="button" class="review-close" aria-label={S.close} onClick={onClose}>×</button>
        {phase !== 'intro' && phase !== 'finish' ? (
          <>
            <div class="review-progress"><span style={{ width: progress + '%' }} /></div>
            <div class="review-progress-label">{passed}/{total}</div>
          </>
        ) : <div class="review-progress-label" />}
      </div>

      <div class="review-content">
        {phase === 'intro' && (
          <div class="review-intro">
            <h1 class="review-title">{S.reviewTitle}</h1>
            <div class="review-subtitle">{S.reviewDueCount.replace('{n}', String(dueCount))}</div>
            <button type="button" class="review-primary" disabled={dueCount === 0} onClick={start}>{S.reviewStart}</button>
          </div>
        )}

        {phase === 'front' && current && (
          <>
            <div class="review-word">{current.word}</div>
            <div class="review-choices">
              <button type="button" class="review-choice" onClick={() => choose('unknown')}>{S.reviewUnknown}</button>
              <button type="button" class="review-choice review-choice--known" onClick={() => choose('known')}>{S.reviewKnown}</button>
            </div>
          </>
        )}

        {phase === 'definition' && current && (
          <>
            <article class="review-definition">
              <div class="review-definition__top">
                <div class="review-definition__word">{current.word}</div>
                <button type="button" class="review-unknown" onClick={markUnknown}>{S.reviewManualUnknown}</button>
              </div>
              <div class="review-definition__body"><Markdown value={current.back || ''} /></div>
            </article>
            <div class="review-actions">
              <button type="button" class="review-chat-link" onClick={() => onOpenChat(current.id)}>{S.reviewChat}</button>
              <button type="button" class="review-next" onClick={next}>{queue.length ? S.reviewNext : S.reviewFinish}</button>
            </div>
            {resetNotice && <div class="review-reset-note">{resetNotice}</div>}
          </>
        )}

        {phase === 'finish' && (
          <div class="review-finish">
            <h1 class="review-title">{S.reviewFinished}</h1>
            <div class="review-subtitle">{S.reviewFinishSummary.replace('{passed}', String(passed)).replace('{remaining}', String(remaining))}</div>
            <button type="button" class="review-primary" onClick={onClose}>{S.reviewClose}</button>
          </div>
        )}
      </div>
    </div>
  )
}
