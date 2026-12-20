import { useEffect, useMemo, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { getAllEntries, getEntry, getMessages, getReviewLogs, putEntry } from './storage.js'
import { isRunning, removeEntry, subscribe } from './entries.js'
import { resetReviewProgress } from './review.js'
import { getReviewSchedule } from './fsrs.js'
import { Modal } from './Modal.jsx'
import { CloseIcon, MoreIcon } from './Icons.jsx'
import './records.css'

function statusLabel(status) {
  if (status === 'pending') return S.recordPending
  if (status === 'failed') return S.recordFailed
  return S.recordExplained
}

function searchableText(entry) {
  const word = String(entry.word || '')
  if (entry.status !== 'explained') return word.toLocaleLowerCase()
  return [
    word,
    entry.back || '',
    entry.note || '',
    ...(entry.occurrences || []).map((item) => item.sentence || ''),
  ].join(' ').toLocaleLowerCase()
}

function preview(entry) {
  if (entry.status !== 'explained') return S.recordPreviewEmpty
  const value = String(entry.back || '').replace(/[#>*_`~\[\]()]/g, ' ').replace(/\s+/g, ' ').trim()
  const firstSentence = value.match(/^.*?[.!?](?=\s|$)|^.*?[。！？]/u)
  return firstSentence ? firstSentence[0].trim() : value || S.recordExplained
}

export function Records({ onOpenEntry, activeBookId = null, onDueChanged, refreshKey = 0, query = '' }) {
  const [entries, setEntries] = useState([])
  const [target, setTarget] = useState(null)
  const [dialogStep, setDialogStep] = useState(0)
  const [counts, setCounts] = useState({ messages: 0, reviews: 0 })
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState('')
  const [menuId, setMenuId] = useState(null)
  const [menuUp, setMenuUp] = useState(false)

  async function refresh() {
    try {
      const rows = await getAllEntries()
      setEntries(rows.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)))
    } catch (_) {
      setNotice(S.recordsLoadFailed)
    }
  }

  useEffect(() => { return subscribe('*', refresh) }, [])
  useEffect(() => { refresh() }, [refreshKey])

  const scopedEntries = useMemo(() => activeBookId ? entries.filter((entry) => entry.bookId === activeBookId) : entries, [entries, activeBookId])

  const visible = useMemo(() => {
    const key = query.trim().toLocaleLowerCase()
    if (!key) return scopedEntries
    return scopedEntries.filter((entry) => searchableText(entry).includes(key))
  }, [scopedEntries, query])

  async function moveOut(entry) {
    try {
      const current = await getEntry(entry.id)
      if (!current || current.bookId !== activeBookId) return
      await putEntry({ ...current, bookId: null })
      setNotice(S.bookReleased)
      await refresh()
      onDueChanged?.()
    } catch (_) { setNotice(S.bookOperationFailed) }
  }

  async function askDelete(entry) {
    try {
      const [messages, reviews] = await Promise.all([
        getMessages(entry.id),
        getReviewLogs(entry.id),
      ])
      setCounts({ messages: messages.length, reviews: reviews.length })
      setTarget(entry)
      setDialogStep(1)
      setNotice('')
    } catch (_) {
      setNotice(S.deleteCountFailed)
    }
  }

  function closeDelete() {
    if (deleting) return
    setTarget(null)
    setDialogStep(0)
  }

  async function confirmDelete() {
    if (dialogStep === 1) {
      setDialogStep(2)
      return
    }
    if (!target || deleting) return
    setDeleting(true)
    try {
      const ok = await removeEntry(target.id)
      if (!ok) throw new Error('Entry not found')
      setEntries((rows) => rows.filter((row) => row.id !== target.id))
      setNotice(S.deleteDone)
      setTarget(null)
      setDialogStep(0)
    } catch (_) {
      setNotice(S.deleteFailed)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div class="records">
      {notice && <div class="records__notice" role="status">{notice}</div>}

      {scopedEntries.length === 0 ? (
        <div class="list-empty">{S.recordsEmpty}</div>
      ) : visible.length === 0 ? (
        <div class="list-empty">{S.listNoMatch}</div>
      ) : (
        <div class="records__list">
          {visible.map((entry) => (
            <div class="record-row" key={entry.id}>
              <button type="button" class="record-row__open" onClick={() => onOpenEntry(entry.id)}>
                <span class="record-row__top">
                  <span class="record-row__word">{entry.word}</span>
                  <span class={'record-row__status record-row__status--' + entry.status}>{statusLabel(entry.status)}</span>
                </span>
                <span class="record-row__preview">{preview(entry)}</span>
              </button>
              <div class="message__menu-wrap">
                <button type="button" class="icon-btn record-row__more" aria-label={S.morePlus} title={S.morePlus}
                  aria-expanded={menuId === entry.id} onClick={(e) => {
                    if (menuId === entry.id) { setMenuId(null); return }
                    const rect = e.currentTarget.getBoundingClientRect()
                    setMenuUp(window.innerHeight - rect.bottom < 210)
                    setMenuId(entry.id)
                  }}><MoreIcon /></button>
                {menuId === entry.id && (
                  <>
                    <button type="button" class="message__menu-dismiss" aria-label={S.close} onClick={() => setMenuId(null)} />
                    <div class={'message__menu' + (menuUp ? ' message__menu--up' : '')}>
                      {activeBookId && <button type="button" aria-label={S.bookMoveOut} title={S.bookMoveOut} onClick={() => { setMenuId(null); moveOut(entry) }}>{S.bookMoveOut}</button>}
                      {entry.status === 'explained' && <button type="button" aria-label={S.reviewManualUnknown} title={S.reviewManualUnknown} onClick={async () => {
                        setMenuId(null)
                        const ok = await resetReviewProgress(entry.id)
                        if (ok) {
                          const { scheduler } = await getReviewSchedule()
                          setNotice(scheduler === 'fsrs' ? S.reviewFsrsAgainNote : S.reviewResetNotice)
                          onDueChanged?.()
                        }
                      }}>{S.reviewManualUnknown}</button>}
                      <button type="button" class="record-row__delete" aria-label={fmt(S.recordDeleteLabel, { word: entry.word })} title={S.recordDelete}
                        disabled={deleting || isRunning(entry.id)} onClick={() => { setMenuId(null); askDelete(entry) }}>{S.recordDelete}</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {target && dialogStep > 0 && (
        <Modal onClose={closeDelete}>
          <section class="dialog records-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="records-delete-title">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={closeDelete}><CloseIcon /></button>
            <h2 class="dialog__title" id="records-delete-title">
              {dialogStep === 1 ? S.deleteTitle : S.deleteAgainTitle}
            </h2>
            <div class="dialog__line">
              {dialogStep === 1
                ? fmt(S.deleteLine, { word: target.word, messages: counts.messages, reviews: counts.reviews })
                : fmt(S.deleteAgainLine, { word: target.word })}
            </div>
            <div class="dialog__actions">
              <button type="button" class="icon-btn icon-btn--text" onClick={closeDelete}>{S.cancel}</button>
              <button type="button" class="icon-btn icon-btn--primary" disabled={deleting} onClick={confirmDelete}>
                {deleting ? S.saving : dialogStep === 1 ? S.next : S.confirmAgain}
              </button>
            </div>
          </section>
        </Modal>
      )}
    </div>
  )
}
