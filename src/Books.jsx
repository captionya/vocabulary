import { useEffect, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { deleteBook, getAllEntries, getBooks, getMessages, getReviewLogs, putBook } from './storage.js'
import { Modal } from './Modal.jsx'
import { ReleaseWordsDialog } from './ReleaseWordsDialog.jsx'
import { CloseIcon } from './Icons.jsx'
import './books.css'

export function Books({ onClose, onOpenBook, onChanged, onDeleted }) {
  const [books, setBooks] = useState([])
  const [counts, setCounts] = useState({})
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const [target, setTarget] = useState(null)
  const [release, setRelease] = useState(null)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)

  async function refresh() {
    const [rows, entries] = await Promise.all([getBooks(), getAllEntries()])
    setBooks(rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)))
    setCounts(entries.reduce((all, entry) => {
      if (entry.bookId) all[entry.bookId] = (all[entry.bookId] || 0) + 1
      return all
    }, {}))
  }

  useEffect(() => { refresh().catch(() => setNotice(S.bookOperationFailed)) }, [])

  async function create() {
    const value = name.trim()
    if (!value) { setNotice(S.bookNameRequired); return }
    setBusy(true)
    try {
      await putBook({ name: value })
      setName('')
      setNotice(S.bookCreated)
      await refresh()
      onChanged?.()
    } catch (_) { setNotice(S.bookOperationFailed) }
    finally { setBusy(false) }
  }

  async function ask(action, book) {
    setBusy(true)
    try {
      const entries = (await getAllEntries()).filter((entry) => entry.bookId === book.id)
      if (action === 'release') {
        if (!entries.length) { setNotice(S.bookReleaseEmpty); return }
        // 与抽屉一致：按 (updatedAt || createdAt) 倒序
        entries.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
        setRelease({ book, entries })
        setNotice('')
        return
      }
      const rows = await Promise.all(entries.map(async (entry) => {
        const [m, r] = await Promise.all([getMessages(entry.id), getReviewLogs(entry.id)])
        return { messages: m.length, reviews: r.length }
      }))
      setTarget({
        book,
        counts: {
          entries: entries.length,
          messages: rows.reduce((n, row) => n + row.messages, 0),
          reviews: rows.reduce((n, row) => n + row.reviews, 0),
        },
      })
      setStep(1)
      setNotice('')
    } catch (_) { setNotice(S.bookOperationFailed) }
    finally { setBusy(false) }
  }

  function closeDelete() {
    if (busy) return
    setTarget(null)
    setStep(0)
  }

  async function confirmDelete() {
    if (!target || busy) return
    if (step === 1) { setStep(2); return }
    setBusy(true)
    try {
      await deleteBook(target.book.id)
      onDeleted?.(target.book.id)
      setNotice(S.bookDeleted)
      setTarget(null)
      setStep(0)
      await refresh()
      onChanged?.()
    } catch (_) { setNotice(S.bookOperationFailed) }
    finally { setBusy(false) }
  }

  async function finishRelease(count) {
    setRelease(null)
    setNotice(fmt(S.releaseDone, { n: String(count) }))
    try { await refresh() } catch (_) { setNotice(S.bookOperationFailed) }
    onChanged?.()
  }

  return (
    <div class="books">
      <form class="books__create" onSubmit={(event) => { event.preventDefault(); create() }}>
        <input value={name} placeholder={S.bookNamePlaceholder} onInput={(event) => setName(event.currentTarget.value)} />
        <button type="submit" disabled={busy || !name.trim()}>{S.bookCreate}</button>
      </form>
      {notice && <div class="books__notice" role="status">{notice}</div>}
      {books.length === 0 ? (
        <div class="books__empty">{S.booksEmpty}</div>
      ) : (
        <div class="books__list">
          {books.map((book) => (
            <section class="books__item" key={book.id}>
              <button type="button" class="books__open" onClick={() => onOpenBook(book.id)}>
                <span class="books__name">{book.name}</span>
                <span class="books__count">{fmt(S.bookCount, { n: counts[book.id] || 0 })}</span>
              </button>
              <div class="books__actions">
                <button type="button" disabled={busy} onClick={() => ask('release', book)}>{S.bookRelease}</button>
                <button type="button" class="books__delete" disabled={busy} onClick={() => ask('delete', book)}>{S.bookDelete}</button>
              </div>
            </section>
          ))}
        </div>
      )}
      {release && (
        <ReleaseWordsDialog
          book={release.book}
          entries={release.entries}
          onClose={() => setRelease(null)}
          onDone={finishRelease} />
      )}
      {target && (
        <Modal onClose={closeDelete}>
          <section class="dialog" role="dialog" aria-modal="true">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={closeDelete}><CloseIcon /></button>
            <h2 class="dialog__title">{S.bookDeleteTitle}</h2>
            <div class="dialog__line">
              {step === 1
                ? fmt(S.bookDeleteLine, { name: target.book.name, ...target.counts })
                : fmt(S.bookDeleteAgain, { name: target.book.name })}
            </div>
            <div class="dialog__actions">
              <button type="button" class="icon-btn icon-btn--text" onClick={closeDelete}>{S.cancel}</button>
              <button type="button" class="icon-btn icon-btn--primary" disabled={busy} onClick={confirmDelete}>
                {step === 1 ? S.next : S.confirmAgain}
              </button>
            </div>
          </section>
        </Modal>
      )}
    </div>
  )
}
