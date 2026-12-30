import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { getAllEntries, getEntry, getMessages, getReviewLogs, putEntry } from './storage.js'
import { isRunning, removeEntry, subscribe } from './entries.js'
import { resetReviewProgress } from './review.js'
import { getReviewSchedule } from './fsrs.js'
import { Modal } from './Modal.jsx'
import { CheckIcon, CloseIcon } from './Icons.jsx'
import './records.css'

const RECORD_LONG_PRESS_MS = 500       // 与 App.jsx 的 LONG_PRESS_MS 保持相同
const RECORD_PRESS_FEEDBACK_MS = 120   // 按下超过它才显示按压态，避免滚动起手闪一下
const RECORD_PRESS_SLOP_PX = 10
const RECORD_CLICK_SUPPRESS_MS = 600   // 松手后清掉 click 抑制标记的兜底延迟
const RECORD_MENU_GAP_PX = 4           // 与 tokens.css 的 --sp-1 保持相同（翻转测量用）

function statusLabel(status) {
  if (status === 'pending') return S.recordPending
  if (status === 'failed') return S.recordFailed
  return null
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

export function Records({ onOpenEntry, activeBookId = null, onDueChanged, refreshKey = 0, query = '', open = false, books = [] }) {
  const [entries, setEntries] = useState([])
  const [target, setTarget] = useState(null)
  const [dialogStep, setDialogStep] = useState(0)
  const [counts, setCounts] = useState({ messages: 0, reviews: 0 })
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState('')
  const [menuId, setMenuId] = useState(null)
  const [menuUp, setMenuUp] = useState(false)
  const [pressingId, setPressingId] = useState(null)
  const [moveTarget, setMoveTarget] = useState(null)
  const [moving, setMoving] = useState(false)
  const [moveError, setMoveError] = useState('')

  const menuRef = useRef(null)
  const rowBtnRef = useRef(null)
  const dialogRef = useRef(null)
  const moveDialogRef = useRef(null)
  const suppressClickRef = useRef(false)
  const suppressTimerRef = useRef(null)
  const pressRef = useRef(null)
  const touchGuardRef = useRef(null)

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

  function clearPressTimers(press) {
    if (!press) return
    if (press.timerFeedback != null) { clearTimeout(press.timerFeedback); press.timerFeedback = null }
    if (press.timerTrigger != null) { clearTimeout(press.timerTrigger); press.timerTrigger = null }
  }

  function detachPressListeners(press) {
    if (!press || !press.offs) return
    const offs = press.offs
    press.offs = []
    offs.forEach((off) => off())
  }

  function clearSuppressTimer() {
    if (suppressTimerRef.current != null) {
      clearTimeout(suppressTimerRef.current)
      suppressTimerRef.current = null
    }
  }

  function armSuppressClear() {
    clearSuppressTimer()
    suppressTimerRef.current = setTimeout(() => {
      suppressTimerRef.current = null
      suppressClickRef.current = false
    }, RECORD_CLICK_SUPPRESS_MS)
  }

  function releaseTouchGuard() {
    const release = touchGuardRef.current
    touchGuardRef.current = null
    if (release) release()
  }

  function cancelPress() {
    const press = pressRef.current
    pressRef.current = null
    if (press) {
      press.state = 'IDLE'
      clearPressTimers(press)
      detachPressListeners(press)
    }
    setPressingId(null)
  }

  function closeMenu({ focusRow = false } = {}) {
    setMenuId(null)
    setMenuUp(false)
    if (focusRow && rowBtnRef.current?.isConnected) rowBtnRef.current.focus({ preventScroll: true })
  }

  function resetAll() {
    cancelPress()
    clearSuppressTimer()
    suppressClickRef.current = false
    releaseTouchGuard()
    setMenuId(null)
    setMenuUp(false)
  }

  function installTouchGuard(button) {
    if (!button || touchGuardRef.current) return
    function stop(event) { event.stopPropagation() }
    function release() {
      button.removeEventListener('touchmove', stop)
      button.removeEventListener('touchend', release)
      button.removeEventListener('touchcancel', release)
      if (touchGuardRef.current === release) touchGuardRef.current = null
    }
    button.addEventListener('touchmove', stop, { passive: true })
    button.addEventListener('touchend', release)
    button.addEventListener('touchcancel', release)
    touchGuardRef.current = release
  }

  function triggerMenu(entry, button) {
    const press = pressRef.current
    if (press) {
      clearPressTimers(press)
      press.state = 'TRIGGERED'
      // 只有按住超时（touch / pen）才有尾随 click 需要吞掉；鼠标右键与键盘菜单键不置标记，否则下一次左键点击会被误吞
      suppressClickRef.current = true
    }
    setPressingId(null)
    setMenuUp(false)
    setMenuId(entry.id)
    rowBtnRef.current = button || rowBtnRef.current
    window.getSelection()?.removeAllRanges?.()
    if (press) installTouchGuard(button)
  }

  function onRowPointerDown(event, entry) {
    if (event.pointerType === 'mouse' || !event.isPrimary || event.button !== 0) return
    clearSuppressTimer()
    suppressClickRef.current = false
    if (pressRef.current) cancelPress()

    const button = event.currentTarget
    const press = {
      state: 'ARMED',
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      entryId: entry.id,
      timerFeedback: null,
      timerTrigger: null,
      offs: [],
    }
    pressRef.current = press
    rowBtnRef.current = button

    press.timerFeedback = setTimeout(() => {
      if (pressRef.current !== press || press.state !== 'ARMED') return
      press.state = 'PRESSING'
      setPressingId(entry.id)
    }, RECORD_PRESS_FEEDBACK_MS)
    press.timerTrigger = setTimeout(() => {
      if (pressRef.current !== press) return
      if (press.state !== 'ARMED' && press.state !== 'PRESSING') return
      triggerMenu(entry, button)
    }, RECORD_LONG_PRESS_MS)

    function onWindowBlur() { cancelPress() }
    function onVisibilityChange() { if (document.visibilityState === 'hidden') cancelPress() }
    function onDocPointerDown(e) {
      if (pressRef.current !== press) return
      if (e.pointerId !== press.pointerId && (press.state === 'ARMED' || press.state === 'PRESSING')) cancelPress()
    }
    function onButtonBlur() {
      if (pressRef.current === press && (press.state === 'ARMED' || press.state === 'PRESSING')) cancelPress()
    }
    function onContentScroll() { cancelPress() }

    window.addEventListener('blur', onWindowBlur)
    press.offs.push(() => window.removeEventListener('blur', onWindowBlur))
    document.addEventListener('visibilitychange', onVisibilityChange)
    press.offs.push(() => document.removeEventListener('visibilitychange', onVisibilityChange))
    document.addEventListener('pointerdown', onDocPointerDown, true)
    press.offs.push(() => document.removeEventListener('pointerdown', onDocPointerDown, true))
    button.addEventListener('blur', onButtonBlur)
    press.offs.push(() => button.removeEventListener('blur', onButtonBlur))
    const content = button.closest('.content')
    if (content) {
      content.addEventListener('scroll', onContentScroll, { passive: true, capture: true })
      press.offs.push(() => content.removeEventListener('scroll', onContentScroll, { capture: true }))
    }
  }

  function onRowPointerMove(event) {
    const press = pressRef.current
    if (!press || press.state === 'IDLE' || press.state === 'TRIGGERED') return
    if (event.pointerId !== press.pointerId) return
    const dx = event.clientX - press.startX
    const dy = event.clientY - press.startY
    if (Math.max(Math.abs(dx), Math.abs(dy)) > RECORD_PRESS_SLOP_PX) cancelPress()
  }

  function onRowPointerUp(event) {
    const press = pressRef.current
    if (!press || event.pointerId !== press.pointerId) return
    if (press.state === 'TRIGGERED') {
      pressRef.current = null
      clearPressTimers(press)
      detachPressListeners(press)
      releaseTouchGuard()
      armSuppressClear()
      return
    }
    cancelPress()
  }

  function onRowPointerCancel(event) {
    const press = pressRef.current
    if (!press || event.pointerId !== press.pointerId) return
    if (press.state === 'TRIGGERED') {
      // 浏览器接管手势时手指可能还在屏上：保留 touchmove 拦截，等原生 touchend / touchcancel 再摘
      pressRef.current = null
      clearPressTimers(press)
      detachPressListeners(press)
      armSuppressClear()
      return
    }
    cancelPress()
  }

  function onRowClick(event, entry) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      event.preventDefault()
      return
    }
    if (menuId === entry.id) {
      closeMenu({ focusRow: true })
      return
    }
    onOpenEntry(entry.id)
  }

  function onRowContextMenu(event, entry) {
    event.preventDefault()
    if (menuId !== entry.id) triggerMenu(entry, event.currentTarget)
  }

  function onRowKeyDown(event, entry) {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault()
      if (menuId !== entry.id) triggerMenu(entry, event.currentTarget)
    }
  }

  function onMenuKeyDown(event) {
    const menu = menuRef.current
    if (!menu) return
    const items = [...menu.querySelectorAll('[role="menuitem"]:not(:disabled)')]
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (items.length === 0) return
      const index = items.indexOf(document.activeElement)
      const next = event.key === 'ArrowDown'
        ? (index + 1 >= items.length ? 0 : index + 1)
        : (index - 1 < 0 ? items.length - 1 : index - 1)
      items[next].focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      if (items.length === 0) return
      ;(event.key === 'Home' ? items[0] : items[items.length - 1]).focus()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu({ focusRow: true })
    } else if (event.key === 'Tab') {
      event.preventDefault()
      closeMenu({ focusRow: true })
    }
  }

  function openMoveBook(entry) {
    setMoveTarget(entry)
    setMoveError('')
  }

  function closeMoveBook() {
    if (moving) return
    setMoveTarget(null)
    setMoveError('')
    if (rowBtnRef.current?.isConnected) rowBtnRef.current.focus({ preventScroll: true })
  }

  async function moveToBook(bookId) {
    if (!moveTarget || moving) return
    const nextBookId = bookId ?? null
    if ((moveTarget.bookId ?? null) === nextBookId) { closeMoveBook(); return }
    setMoving(true)
    setMoveError('')
    try {
      const fresh = await getEntry(moveTarget.id)
      if (!fresh) throw new Error('Entry not found')
      await putEntry({ ...fresh, bookId: nextBookId }, { touch: false })
      const book = books.find((row) => row.id === nextBookId)
      setNotice(book ? fmt(S.moveBookDone, { name: book.name }) : S.moveBookOut)
      setMoveTarget(null)
      await refresh()
      onDueChanged?.()
    } catch (_) {
      setMoveError(S.bookOperationFailed)
    } finally {
      setMoving(false)
    }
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
    if (rowBtnRef.current?.isConnected) rowBtnRef.current.focus({ preventScroll: true })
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

  // 打开菜单后：先把行滚进可视区，再按 .content 可视区判断向下还是向上翻，最后把焦点交给第一个可用菜单项
  useLayoutEffect(() => {
    if (!menuId) return
    const menu = menuRef.current
    if (!menu) return
    const row = menu.closest('.record-row')
    const content = menu.closest('.content')
    if (!row) return
    row.scrollIntoView({ block: 'nearest' })
    if (content) {
      const cr = content.getBoundingClientRect()
      const rr = row.getBoundingClientRect()
      const need = menu.offsetHeight + RECORD_MENU_GAP_PX
      const below = cr.bottom - rr.bottom
      const above = rr.top - cr.top
      const up = below < need && above > below
      if (up !== menuUp) setMenuUp(up)
    }
    menu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [menuId])

  // 菜单打开期间：点菜单外任意处关闭；Escape 关闭并把焦点还给行按钮
  useEffect(() => {
    if (!menuId) return
    function onDocPointerDown(event) {
      const row = menuRef.current?.closest('.record-row')
      if (row && row.contains(event.target)) return
      closeMenu()
    }
    function onDocKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMenu({ focusRow: true })
      }
    }
    document.addEventListener('pointerdown', onDocPointerDown, true)
    document.addEventListener('keydown', onDocKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onDocPointerDown, true)
      document.removeEventListener('keydown', onDocKeyDown, true)
    }
  }, [menuId])

  // 抽屉关闭时清掉菜单、计时器与触摸拦截
  useEffect(() => {
    if (!open) resetAll()
  }, [open])

  // 搜索过滤 / 删除 / 移出书籍让菜单所在行消失时，直接收掉菜单
  useEffect(() => {
    if (menuId && !visible.some((entry) => entry.id === menuId)) {
      setMenuId(null)
      setMenuUp(false)
    }
  }, [visible, menuId])

  useEffect(() => {
    if (dialogStep === 1) dialogRef.current?.focus()
  }, [dialogStep])

  useEffect(() => {
    if (moveTarget) moveDialogRef.current?.focus()
  }, [moveTarget])

  useEffect(() => {
    return () => resetAll()
  }, [])

  return (
    <div class="records">
      {notice && <div class="records__notice" role="status">{notice}</div>}

      {scopedEntries.length === 0 ? (
        <div class="list-empty">{S.recordsEmpty}</div>
      ) : visible.length === 0 ? (
        <div class="list-empty">{S.listNoMatch}</div>
      ) : (
        <>
          <span id="records-hint" class="records__sr-only">{S.recordMenuHint}</span>
          <div class="records__list" role="list">
            {visible.map((entry) => {
              const label = statusLabel(entry.status)
              const isMenuOpen = menuId === entry.id
              let btnClass = 'record-row__open'
              if (entry.status === 'pending') btnClass += ' record-row__open--pending'
              else if (entry.status === 'failed') btnClass += ' record-row__open--failed'
              if (pressingId === entry.id) btnClass += ' is-pressing'
              return (
                <div class={'record-row' + (isMenuOpen ? ' is-menu-open' : '')} role="listitem" key={entry.id}>
                  <button
                    type="button"
                    class={btnClass}
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                    aria-describedby="records-hint"
                    onPointerDown={(event) => onRowPointerDown(event, entry)}
                    onPointerMove={onRowPointerMove}
                    onPointerUp={onRowPointerUp}
                    onPointerCancel={onRowPointerCancel}
                    onClick={(event) => onRowClick(event, entry)}
                    onContextMenu={(event) => onRowContextMenu(event, entry)}
                    onKeyDown={(event) => onRowKeyDown(event, entry)}
                  >
                    <span class="record-row__word">{entry.word}</span>
                    {label && <span class={'record-row__state record-row__state--' + entry.status}>{label}</span>}
                  </button>
                  {isMenuOpen && (
                    <div
                      class={'record-row__menu' + (menuUp ? ' record-row__menu--up' : '')}
                      role="menu"
                      aria-label={fmt(S.recordMenuLabel, { word: entry.word })}
                      ref={menuRef}
                      onKeyDown={onMenuKeyDown}
                    >
                      {(books.length > 0 || entry.bookId) && (
                        <button type="button" role="menuitem" tabIndex={-1}
                          onClick={() => { closeMenu(); openMoveBook(entry) }}>{S.moveBook}</button>
                      )}
                      {entry.status === 'explained' && (
                        <button type="button" role="menuitem" tabIndex={-1} onClick={async () => {
                          closeMenu()
                          const ok = await resetReviewProgress(entry.id)
                          if (ok) {
                            const { scheduler } = await getReviewSchedule()
                            setNotice(scheduler === 'fsrs' ? S.reviewFsrsAgainNote : S.reviewResetNotice)
                            onDueChanged?.()
                          }
                        }}>{S.reviewManualUnknown}</button>
                      )}
                      <button type="button" role="menuitem" tabIndex={-1} class="record-row__delete"
                        aria-label={fmt(S.recordDeleteLabel, { word: entry.word })}
                        disabled={deleting || isRunning(entry.id)}
                        onClick={() => { closeMenu(); askDelete(entry) }}>{S.recordDelete}</button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      {target && dialogStep > 0 && (
        <Modal onClose={closeDelete}>
          <section class="dialog records-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="records-delete-title"
            tabIndex={-1} ref={dialogRef}>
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

      {moveTarget && (
        <Modal onClose={closeMoveBook}>
          <section class="dialog move-book" role="dialog" aria-modal="true" aria-labelledby="move-book-title"
            tabIndex={-1} ref={moveDialogRef}>
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close}
              onClick={closeMoveBook}><CloseIcon /></button>
            <h2 class="dialog__title" id="move-book-title">{S.moveBookTitle}</h2>
            <div class="move-book__list">
              {[{ id: null, name: S.bookUncategorized }, ...books.map((book) => ({ id: book.id, name: book.name }))].map((option) => {
                const current = (moveTarget.bookId ?? null) === option.id
                return (
                  <button type="button" key={option.id ?? 'uncategorized'} disabled={moving}
                    class={'move-book__option' + (current ? ' is-current' : '')}
                    aria-current={current ? 'true' : undefined}
                    onClick={() => moveToBook(option.id)}>
                    <span class="move-book__name">{option.name}</span>
                    {current && <span class="move-book__check"><CheckIcon size={16} /></span>}
                  </button>
                )
              })}
            </div>
            {moveError && <p class="move-book__error" role="alert">{moveError}</p>}
          </section>
        </Modal>
      )}
    </div>
  )
}