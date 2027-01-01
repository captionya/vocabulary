import { useEffect, useRef, useState } from 'preact/hooks'
import { Markdown } from './Markdown.jsx'
import { getAllEntries, getBooks, getEntriesDue, newId, todayLocal } from './storage.js'
import { recordDueAnswer, recordFreeAnswer, resetReviewProgress } from './review.js'
import { FSRS_GRADES, getReviewSchedule, recordFsrsAnswer, recordFsrsFreeAnswer } from './fsrs.js'
import { toUiError } from './uiError.js'
import { S, fmt } from './strings.js'
import { BackIcon, CloseIcon } from './Icons.jsx'
import { Pronounce } from './Pronounce.jsx'
import { ensurePhonetic } from './phonetic.js'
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
  const [scheduler, setScheduler] = useState('classic')
  const [retention, setRetention] = useState(0.9)
  const [scheduleReady, setScheduleReady] = useState(false)

  /** 点击后正在写库：防止连点重复记日志、重复加过关数 */
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  /** 释义正文的滚动容器，换词时回到顶部 */
  const bodyRef = useRef(null)
  /** 读取或保存失败时的提示；null 表示没有错误 */
  const [error, setError] = useState(null)

  function lock() { busyRef.current = true; setBusy(true) }
  function unlock() { busyRef.current = false; setBusy(false) }
  function reportError(e, fallback) { setError(toUiError(e, fallback)) }

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [current?.id, phase])

  useEffect(() => {
    const id = current?.id
    if (!id || current?.phonetic) return
    let alive = true
    ensurePhonetic(id).then((value) => {
      if (alive && value) setCurrent((item) => (item && item.id === id ? { ...item, phonetic: value } : item))
    }).catch(() => {})
    return () => { alive = false }
  }, [current?.id])

  useEffect(() => {
    let alive = true
    getReviewSchedule()
      .then((s) => {
        if (alive) {
          setScheduler(s.scheduler)
          setRetention(s.retention)
        }
      })
      .catch(() => {})
      .finally(() => { if (alive) setScheduleReady(true) })
    return () => { alive = false }
  }, [])

  function begin(rows, nextMode) {
    const dueOf = (entry) => (scheduler === 'fsrs'
      ? (entry.fsrs?.due || entry.review?.nextDue)
      : entry.review?.nextDue) || ''
    const ordered = nextMode === 'due'
      ? [...rows].sort((a, b) => dueOf(a).localeCompare(dueOf(b)) || (a.createdAt || 0) - (b.createdAt || 0))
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
    setError(null)
    try {
      const rows = await getEntriesDue(todayLocal(), currentBookId ? { bookId: currentBookId } : {})
      begin(rows, 'due')
    } catch (e) {
      reportError(e, S.reviewReadFailed)
    }
  }

  async function openScope() {
    setPhase('scope')
    setError(null)
    try {
      const [entries, bookRows] = await Promise.all([getAllEntries(), getBooks()])
      setScopeEntries(entries)
      setScopeBooks(bookRows)
      setScopeCounts(entries.reduce((counts, entry) => {
        if (entry.status === 'explained' && entry.bookId) counts[entry.bookId] = (counts[entry.bookId] || 0) + 1
        return counts
      }, {}))
    } catch (e) {
      // 读不出来就说读不出来，不能显示成"还没有可复习的词"
      reportError(e, S.reviewReadFailed)
      setScopeEntries([])
      setScopeBooks([])
      setScopeCounts({})
    }
  }

  function startFree() {
    begin(shuffleEntries(scopePool), 'free')
  }

  async function choose(result) {
    if (!current || busyRef.current) return
    lock()
    setError(null)
    try {
      const previous = attemptsRef.current[current.id] || { hadUnknown: false, consecutiveKnown: 0 }
      const outcome = mode === 'due'
        ? await recordDueAnswer(current.id, sessionId, result, previous)
        : await recordFreeAnswer(current.id, sessionId, result, previous)

      if (outcome.missing) {
        // 这个词在本轮开始后被删掉了：直接跳过，别让按钮点成死键
        await advance()
        return
      }

      const nextAttempt = outcome.attempt
      const passedNow = outcome.passed

      if (passedNow) {
        setPassed((n) => n + 1)
        const rest = { ...attemptsRef.current }; delete rest[current.id]; attemptsRef.current = rest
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
      setResetNotice(mode === 'free' && result === 'unknown' ? S.reviewFreeResetNote : '')
      setPhase('definition')
    } catch (e) {
      reportError(e, S.reviewSaveFailed)
    } finally { unlock() }
  }

  async function chooseFsrs(grade) {
    if (!current || busyRef.current) return
    lock()
    setError(null)
    try {
      const outcome = mode === 'due'
        ? await recordFsrsAnswer(current.id, sessionId, grade.rating, retention)
        : await recordFsrsFreeAnswer(current.id, sessionId, grade.rating)
      if (outcome.missing) {
        await advance()
        return
      }
      setPassed((n) => n + 1)
      const rest = { ...attemptsRef.current }
      delete rest[current.id]
      attemptsRef.current = rest
      if (grade.id === 'again') {
        setResetNotice(mode === 'free' ? S.reviewFsrsFreeAgainNote : S.reviewFsrsAgainNote)
      } else if (mode === 'due' && outcome.due) {
        setResetNotice(fmt(S.reviewFsrsNextNote, { label: S[grade.labelKey], date: outcome.due }))
      } else {
        setResetNotice('')
      }
      setPhase('definition')
    } catch (e) {
      reportError(e, S.reviewSaveFailed)
    } finally { unlock() }
  }

  async function markUnknown() {
    if (scheduler === 'fsrs') return
    if (!current || busyRef.current) return
    lock()
    setError(null)
    try {
      const ok = await resetReviewProgress(current.id)
      if (!ok) return
      const rest = { ...attemptsRef.current }; delete rest[current.id]; attemptsRef.current = rest
      setQueue((items) => items.filter((item) => item.id !== current.id))
      setResetNotice(S.reviewResetNotice)
      onChanged?.()
    } catch (e) {
      reportError(e, S.reviewSaveFailed)
    } finally { unlock() }
  }

  /** 切到队列里的下一个词；队列空了就收尾。调用方负责加锁。 */
  async function advance() {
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

  async function next() {
    if (busyRef.current) return
    lock()
    setError(null)
    try { await advance() } catch (e) { reportError(e, S.reviewReadFailed) } finally { unlock() }
  }

  const progress = total ? Math.min(100, (passed / total) * 100) : 0
  const explainedPool = scopeEntries.filter((entry) => entry.status === 'explained')
  const scopePool = allSelected ? explainedPool : explainedPool.filter((entry) => selectedBooks.includes(entry.bookId))

  return (
    <div class="review-screen">
      <div class="review-header">
        {phase === 'scope' ? (
          <button type="button" class="review-back" aria-label={S.reviewBack} onClick={() => setPhase('intro')}>
            <BackIcon />
          </button>
        ) : (
          <button type="button" class="review-close" aria-label={S.reviewExit} onClick={onClose}>
            <CloseIcon size={21} />
          </button>
        )}
        {phase !== 'intro' && phase !== 'scope' && phase !== 'finish' ? (
          <>
            <div class="review-progress"><span style={{ width: progress + '%' }} /></div>
            <div class="review-progress-label">{S.reviewLeft.replace('{n}', String(Math.max(0, total - passed)))}</div>
          </>
        ) : <div class="review-progress-label" />}
      </div>

      {error && (
        <div class="review-error" role="status">
          <p>{error.text}</p>
          {error.detail && (
            <details>
              <summary>{S.showDetail}</summary>
              <pre>{error.detail}</pre>
            </details>
          )}
        </div>
      )}

      <div class={phase === 'definition' && current
        ? 'review-content review-content--definition'
        : phase === 'scope'
          ? 'review-content review-content--scope'
          : 'review-content'}>
        {phase === 'intro' && (
          <div class="review-intro">
            <h1 class="review-title">{S.reviewTitle}</h1>
            <div class="review-subtitle">{dueCount === 0 ? S.reviewDoneToday : S.reviewDueCount.replace('{n}', String(dueCount))}</div>
            <div class="review-mode-note">
              {scheduler === 'fsrs'
                ? fmt(S.reviewMetaFsrs, { n: String(Math.round(retention * 100)) })
                : S.reviewMetaClassic}
            </div>
            <div class="review-actions">
              <button type="button" class="review-primary" disabled={!scheduleReady || dueCount === 0} onClick={startDue}>{S.reviewStart}</button>
              <button type="button" class="review-outline" disabled={!scheduleReady} onClick={openScope}>{S.reviewFreeStart}</button>
            </div>
          </div>
        )}

        {phase === 'scope' && (
          <div class="review-scope">
            <div class="review-scope__head">
              <h1 class="review-title review-title--left">{S.reviewFreeTitle}</h1>
              <div class="review-scope__desc">{scheduler === 'fsrs' ? S.reviewFreeDescFsrs : S.reviewFreeDesc}</div>
            </div>
            <div class="review-scope__list">
              <button
                type="button"
                class={allSelected ? 'review-scope__row is-on' : 'review-scope__row'}
                aria-pressed={allSelected}
                onClick={() => { setAllSelected(true); setSelectedBooks([]) }}
              >
                <span class="review-scope__name">{S.reviewScopeAll}</span>
                <span class="review-scope__count">{fmt(S.bookCount, { n: String(explainedPool.length) })}</span>
                <span class="review-scope__check" aria-hidden="true" />
              </button>
              {scopeBooks.map((book) => {
                const count = scopeCounts[book.id] || 0
                const selected = !allSelected && selectedBooks.includes(book.id)
                return (
                  <button
                    type="button"
                    class={selected ? 'review-scope__row is-on' : 'review-scope__row'}
                    aria-pressed={selected}
                    disabled={count === 0}
                    onClick={() => {
                      if (allSelected) {
                        setAllSelected(false)
                        setSelectedBooks([book.id])
                      } else {
                        setSelectedBooks((rows) => rows.includes(book.id)
                          ? rows.filter((id) => id !== book.id)
                          : [...rows, book.id])
                      }
                    }}
                  >
                    <span class="review-scope__name">{book.name}</span>
                    <span class="review-scope__count">{fmt(S.bookCount, { n: String(count) })}</span>
                    <span class="review-scope__check" aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {phase === 'front' && current && (
          <>
            <div class="review-word">{current.word}</div>
            <Pronounce word={current.word} phonetic={current.phonetic || ''} align="center" />
            {scheduler === 'fsrs' ? (
              <div class="review-choices review-choices--fsrs">
                {FSRS_GRADES.map((grade) => (
                  <button
                    key={grade.id}
                    type="button"
                    class={'review-choice review-choice--' + grade.id}
                    disabled={busy}
                    onClick={() => chooseFsrs(grade)}
                  >
                    {S[grade.labelKey]}
                  </button>
                ))}
              </div>
            ) : (
              <div class="review-choices">
                <button type="button" class="review-choice" disabled={busy} onClick={() => choose('unknown')}>{S.reviewUnknown}</button>
                <button type="button" class="review-choice review-choice--known" disabled={busy} onClick={() => choose('known')}>{S.reviewKnown}</button>
              </div>
            )}
          </>
        )}

        {phase === 'definition' && current && (
          <article class="review-definition">
            <div class="review-definition__top">
              <div class="review-definition__heading">
                <div class="review-definition__word">{current.word}</div>
                <Pronounce word={current.word} phonetic={current.phonetic || ''} />
              </div>
              {scheduler !== 'fsrs' && (
                <button type="button" class="review-unknown" disabled={busy} onClick={markUnknown}>{S.reviewManualUnknown}</button>
              )}
            </div>
            {resetNotice && <div class="review-reset-note">{resetNotice}</div>}
            <div class="review-definition__body" ref={bodyRef}><Markdown value={current.back || ''} /></div>
            <button type="button" class="review-chat-link" onClick={() => onOpenChat(current.id)}>{S.reviewChat}</button>
          </article>
        )}

        {phase === 'finish' && (
          <div class="review-finish">
            <h1 class="review-title">{S.reviewFinished}</h1>
            {emptyNotice && <div class="review-subtitle">{emptyNotice}</div>}
            <div class="review-subtitle">{mode === 'free'
              ? S.reviewFreeSummary.replace('{passed}', String(passed))
              : (scheduler === 'fsrs'
                  ? S.reviewFinishSummaryFsrs.replace('{passed}', String(passed)).replace('{remaining}', String(remaining))
                  : S.reviewFinishSummary.replace('{passed}', String(passed)).replace('{remaining}', String(remaining)))}</div>
            <button type="button" class="review-primary" onClick={onClose}>{S.reviewClose}</button>
          </div>
        )}
      </div>

      {/* 操作栏在滚动区之外：正文再长，"下一个"也一直贴在底部 */}
      {phase === 'definition' && current && (
        <div class="review-footer">
          <div class="review-footer__inner">
            <button type="button" class="review-next" disabled={busy} onClick={next}>{queue.length ? S.reviewNext : S.reviewFinish}</button>
          </div>
        </div>
      )}
      {phase === 'scope' && (
        <div class="review-footer">
          <div class="review-footer__inner">
            <button type="button" class={scopePool.length ? 'review-next' : 'review-next review-next--empty'} disabled={scopePool.length === 0} onClick={startFree}>
              {scopePool.length
                ? fmt(S.reviewStartCount, { n: String(scopePool.length) })
                : (explainedPool.length === 0 ? S.reviewFreeEmpty : S.reviewScopeNone)}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
