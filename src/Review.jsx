import { useRef, useState } from 'preact/hooks'
import { Markdown } from './Markdown.jsx'
import { getAllEntries, getEntriesDue, newId, todayLocal } from './storage.js'
import { recordDueAnswer, recordFreeAnswer, resetReviewProgress } from './review.js'
import { S } from './strings.js'
import './review.css'

export function Review({ dueCount, currentBookId = null, books = [], onClose, onOpenChat, onChanged }) {
  const [phase, setPhase] = useState('intro')
  const [mode, setMode] = useState('due')
  const [allSelected, setAllSelected] = useState(true)
  const [selectedBooks, setSelectedBooks] = useState([])
  const [queue, setQueue] = useState([])
  const [current, setCurrent] = useState(null)
  const attemptsRef = useRef({})
  const [sessionId, setSessionId] = useState('')
  const [passed, setPassed] = useState(0)
  const [total, setTotal] = useState(dueCount)
  const [resetNotice, setResetNotice] = useState('')
  const [remaining, setRemaining] = useState(0)
  const [emptyNotice, setEmptyNotice] = useState('')

  function begin(rows, nextMode) {
    const ordered = rows.sort((a, b) => nextMode === 'due'
      ? (a.review?.nextDue || '').localeCompare(b.review?.nextDue || '') || (a.createdAt || 0) - (b.createdAt || 0)
      : (a.createdAt || 0) - (b.createdAt || 0))
    setMode(nextMode)
    setTotal(ordered.length)
    setPassed(0)
    attemptsRef.current = {}
    setSessionId(newId())
    setQueue(ordered.slice(1))
    setCurrent(ordered[0] || null)
    setEmptyNotice(!ordered.length && nextMode === 'free' ? S.reviewFreeEmpty : '')
    setPhase(ordered.length ? 'front' : 'finish')
  }

  async function startDue() {
    const rows = await getEntriesDue(todayLocal(), currentBookId ? { bookId: currentBookId } : {})
    begin(rows, 'due')
  }

  async function startFree() {
    const all = await getAllEntries()
    const explained = all.filter((entry) => entry.status === 'explained')
    const rows = allSelected
      ? explained
      : explained.filter((entry) => selectedBooks.includes(entry.bookId))
    begin(rows, 'free')
  }

  async function choose(result) {
    if (!current) return
    const previous = attemptsRef.current[current.id] || { hadUnknown: false, consecutiveKnown: 0 }
    const outcome = mode === 'due'
      ? await recordDueAnswer(current.id, sessionId, result, previous)
      : await recordFreeAnswer(current.id, sessionId, result)
    if (outcome.missing) return

    const nextAttempt = result === 'unknown'
      ? { hadUnknown: true, consecutiveKnown: 0 }
      : {
          hadUnknown: Boolean(previous.hadUnknown),
          consecutiveKnown: previous.hadUnknown ? (previous.consecutiveKnown || 0) + 1 : 1,
        }
    const passedNow = mode === 'due' ? outcome.passed : result === 'known' && (!nextAttempt.hadUnknown || nextAttempt.consecutiveKnown >= 2)

    if (passedNow) {
      setPassed((n) => n + 1)
      const next = { ...attemptsRef.current }; delete next[current.id]; attemptsRef.current = next
    } else {
      attemptsRef.current = { ...attemptsRef.current, [current.id]: nextAttempt }
      if (result === 'unknown' || nextAttempt.hadUnknown) {
        setQueue((items) => {
          const rest = items.filter((item) => item.id !== current.id)
          const onlyUnknownLeft = rest.length > 0 && rest.every((item) => attemptsRef.current[item.id]?.hadUnknown)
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
    const next = { ...attemptsRef.current }; delete next[current.id]; attemptsRef.current = next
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
    if (mode === 'due') {
      const rows = await getEntriesDue(todayLocal(), currentBookId ? { bookId: currentBookId } : {})
      setRemaining(rows.length)
    } else {
      const dueRows = await getEntriesDue(todayLocal())
      setRemaining(dueRows.filter((entry) => allSelected || selectedBooks.includes(entry.bookId)).length)
    }
    setCurrent(null)
    setPhase('finish')
    onChanged?.()
  }

  const progress = total ? Math.min(100, (passed / total) * 100) : 0

  return (
    <div class="review-screen">
      <div class="review-header">
        <button type="button" class="review-close" aria-label={S.close} onClick={onClose}>×</button>
        {phase !== 'intro' && phase !== 'scope' && phase !== 'finish' ? (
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
            <button type="button" class="review-primary" disabled={dueCount === 0} onClick={startDue}>{S.reviewDueMode}</button>
            <button type="button" class="review-secondary" onClick={() => setPhase('scope')}>{S.reviewFreeMode}</button>
          </div>
        )}

        {phase === 'scope' && (
          <div class="review-scope">
            <h1 class="review-title">{S.reviewFreeTitle}</h1>
            <label class="review-scope__row">
              <input type="checkbox" checked={allSelected} onChange={(event) => setAllSelected(event.currentTarget.checked)} />
              <span>{S.bookAll}</span>
            </label>
            {books.map((book) => (
              <label class="review-scope__row" key={book.id}>
                <input
                  type="checkbox"
                  checked={allSelected || selectedBooks.includes(book.id)}
                  disabled={allSelected}
                  onChange={(event) => setSelectedBooks((rows) => event.currentTarget.checked ? [...rows, book.id] : rows.filter((id) => id !== book.id))}
                />
                <span>{book.name}</span>
              </label>
            ))}
            <button type="button" class="review-primary" disabled={!allSelected && selectedBooks.length === 0} onClick={startFree}>{S.reviewFreeStart}</button>
            <button type="button" class="review-secondary" onClick={() => setPhase('intro')}>{S.cancel}</button>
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
            {emptyNotice && <div class="review-subtitle">{emptyNotice}</div>}
            <div class="review-subtitle">{S.reviewFinishSummary.replace('{passed}', String(passed)).replace('{remaining}', String(remaining))}</div>
            <button type="button" class="review-primary" onClick={onClose}>{S.reviewClose}</button>
          </div>
        )}
      </div>
    </div>
  )
}
