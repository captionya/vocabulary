import { useRef, useState } from 'preact/hooks'
import { Markdown } from './Markdown.jsx'
import { getAllEntries, getBooks, getEntriesDue, newId, todayLocal } from './storage.js'
import { recordDueAnswer, recordFreeAnswer, resetReviewProgress } from './review.js'
import { S } from './strings.js'
import './review.css'

const RECHECK_GAP = 7

function shuffleEntries(rows) {
  const result = [...rows]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function Review({ dueCount, currentBookId = null, onClose, onOpenChat, onChanged }) {
  const [phase, setPhase] = useState('intro')
  const [mode, setMode] = useState('due')
  const [allSelected, setAllSelected] = useState(true)
  const [selectedBooks, setSelectedBooks] = useState([])
  const [scopeBooks, setScopeBooks] = useState([])
  const [scopeCounts, setScopeCounts] = useState({})
  const [scopeEntries, setScopeEntries] = useState([])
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
    const ordered = nextMode === 'due'
      ? [...rows].sort((a, b) => (a.review?.nextDue || '').localeCompare(b.review?.nextDue || '') || (a.createdAt || 0) - (b.createdAt || 0))
      : [...rows]
    setMode(nextMode)
    setTotal(ordered.length)
    setPassed(0)
    setRemaining(0)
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

  async function openScope() {
    setPhase('scope')
    try {
      const [entries, bookRows] = await Promise.all([getAllEntries(), getBooks()])
      setScopeEntries(entries)
      setScopeBooks(bookRows)
      setScopeCounts(entries.reduce((counts, entry) => {
        if (entry.status === 'explained' && entry.bookId) counts[entry.bookId] = (counts[entry.bookId] || 0) + 1
        return counts
      }, {}))
    } catch (_) {
      setScopeEntries([])
      setScopeBooks([])
      setScopeCounts({})
    }
  }

  function startFree() {
    const explained = scopeEntries.filter((entry) => entry.status === 'explained')
    const rows = allSelected
      ? explained
      : explained.filter((entry) => selectedBooks.includes(entry.bookId))
    begin(shuffleEntries(rows), 'free')
  }

  async function choose(result) {
    if (!current) return
    const previous = attemptsRef.current[current.id] || { hadUnknown: false, consecutiveKnown: 0 }
    const outcome = mode === 'due'
      ? await recordDueAnswer(current.id, sessionId, result, previous)
       : await recordFreeAnswer(current.id, sessionId, result, previous)
    if (outcome.missing) return

    const nextAttempt = outcome.attempt
    const passedNow = outcome.passed

    if (passedNow) {
      setPassed((n) => n + 1)
      const next = { ...attemptsRef.current }; delete next[current.id]; attemptsRef.current = next
    } else {
      attemptsRef.current = { ...attemptsRef.current, [current.id]: nextAttempt }
      if (result === 'unknown' || nextAttempt.hadUnknown) {
        setQueue((items) => {
          const rest = items.filter((item) => item.id !== current.id)
          // Space the recheck by up to seven unanswered words; use the shorter gap when fewer remain.
          const insertAt = Math.min(RECHECK_GAP, rest.length)
          rest.splice(insertAt, 0, current)
          return rest
        })
      }
    }
    setResetNotice('')
    setPhase('definition')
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
            <div class="review-progress-label">{S.reviewLeft.replace('{n}', String(Math.max(0, total - passed)))}</div>
          </>
        ) : <div class="review-progress-label" />}
      </div>

      <div class="review-content">
        {phase === 'intro' && (
          <div class="review-intro">
            <h1 class="review-title">{S.reviewTitle}</h1>
            <div class="review-subtitle">{dueCount === 0 ? S.reviewDoneToday : S.reviewDueCount.replace('{n}', String(dueCount))}</div>
            <button type="button" class="review-primary" disabled={dueCount === 0} onClick={startDue}>{S.reviewStart}</button>
            <button type="button" class="review-secondary" onClick={openScope}>{S.reviewFreeStart}</button>
          </div>
        )}

        {phase === 'scope' && (
          <div class="review-scope">
            <h1 class="review-title">{S.reviewFreeTitle}</h1>
            <label class="review-scope__row review-scope__row--all">
              <input type="checkbox" checked={allSelected} onChange={(event) => setAllSelected(event.currentTarget.checked)} />
              <span>{S.reviewScopeAll}</span>
            </label>
            {scopeBooks.map((book) => (
              <label class="review-scope__row" key={book.id}>
                <input
                  type="checkbox"
                  checked={allSelected || selectedBooks.includes(book.id)}
                  disabled={allSelected}
                  onChange={(event) => setSelectedBooks((rows) => event.currentTarget.checked ? [...rows, book.id] : rows.filter((id) => id !== book.id))}
                />
                <span>{book.name} · {S.bookCount.replace('{n}', String(scopeCounts[book.id] || 0))}</span>
                {allSelected && <span class="review-scope__included">{S.reviewScopeIncluded}</span>}
              </label>
            ))}
            <button type="button" class="review-primary" disabled={!allSelected && selectedBooks.length === 0} onClick={startFree}>{S.reviewStart}</button>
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
              {resetNotice && <div class="review-reset-note">{resetNotice}</div>}
              <div class="review-definition__body"><Markdown value={current.back || ''} /></div>
              <button type="button" class="review-chat-link" onClick={() => onOpenChat(current.id)}>{S.reviewChat}</button>
            </article>
            <div class="review-actions">
              <button type="button" class="review-next" onClick={next}>{queue.length ? S.reviewNext : S.reviewFinish}</button>
            </div>
          </>
        )}

        {phase === 'finish' && (
          <div class="review-finish">
            <h1 class="review-title">{S.reviewFinished}</h1>
            {emptyNotice && <div class="review-subtitle">{emptyNotice}</div>}
            <div class="review-subtitle">{mode === 'free'
              ? S.reviewFreeSummary.replace('{passed}', String(passed))
              : S.reviewFinishSummary.replace('{passed}', String(passed)).replace('{remaining}', String(remaining))}</div>
            <button type="button" class="review-primary" onClick={onClose}>{S.reviewClose}</button>
          </div>
        )}
      </div>
    </div>
  )
}
