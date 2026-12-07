import { useEffect, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { deleteBook, getAllEntries, getBooks, getMessages, getReviewLogs, releaseBookEntries, putBook } from './storage.js'
import './books.css'

export function Books({ onClose, onOpenBook, onChanged }) {
  const [books, setBooks] = useState([])
  const [counts, setCounts] = useState({})
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const [target, setTarget] = useState(null)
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
      let messages = 0
      let reviews = 0
      if (action === 'delete') {
        const rows = await Promise.all(entries.map(async (entry) => {
          const [m, r] = await Promise.all([getMessages(entry.id), getReviewLogs(entry.id)])
          return { messages: m.length, reviews: r.length }
        }))
        messages = rows.reduce((n, row) => n + row.messages, 0)
        reviews = rows.reduce((n, row) => n + row.reviews, 0)
      }
      setTarget({ action, book, counts: { entries: entries.length, messages, reviews } })
      setStep(1)
      setNotice('')
    } catch (_) { setNotice(S.bookOperationFailed) }
    finally { setBusy(false) }
  }

  function closeDialog() {
    if (busy) return
    setTarget(null)
    setStep(0)
  }

  async function confirm() {
    if (!target || busy) return
    if (step === 1) { setStep(2); return }
    setBusy(true)
    try {
      if (target.action === 'release') {
        await releaseBookEntries(target.book.id)
        setNotice(S.bookReleased)
      } else {
        await deleteBook(target.book.id)
        setNotice(S.bookDeleted)
      }
      setTarget(null)
      setStep(0)
      await refresh()
      onChanged?.()
    } catch (_) { setNotice(S.bookOperationFailed) }
    finally { setBusy(false) }
  }

  return (
    <div class="books">
      <div class="books__top">
        <button type="button" class="icon-btn icon-btn--text" onClick={onClose}>{S.bookBack}</button>
        <span class="books__heading">{S.booksTitle}</span>
      </div>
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
      {target && (
        <div class="dialog-mask" onClick={(event) => { if (event.target === event.currentTarget) closeDialog() }}>
          <section class="dialog" role="dialog" aria-modal="true">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={closeDialog}>×</button>
            <h2 class="dialog__title">
              {target.action === 'release' ? S.bookReleaseTitle : S.bookDeleteTitle}
            </h2>
            <div class="dialog__line">
              {step === 1
                ? (target.action === 'release'
                  ? fmt(S.bookReleaseLine, { entries: target.counts.entries })
                  : fmt(S.bookDeleteLine, { name: target.book.name, ...target.counts }))
                : (target.action === 'release'
                  ? fmt(S.bookReleaseAgain, { name: target.book.name, entries: target.counts.entries })
                  : fmt(S.bookDeleteAgain, { name: target.book.name }))}
            </div>
            <div class="dialog__actions">
              <button type="button" class="icon-btn icon-btn--text" onClick={closeDialog}>{S.cancel}</button>
              <button type="button" class="icon-btn icon-btn--primary" disabled={busy} onClick={confirm}>
                {step === 1 ? S.next : S.confirmAgain}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
