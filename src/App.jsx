import { useEffect, useRef, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { Settings } from './Settings.jsx'
import { Chat } from './Chat.jsx'
import { Records } from './Records.jsx'
import { getBackupReminder } from './backup.js'
import { recoverInterrupted, subscribe } from './entries.js'
import { getBooks, getEntry, getEntriesDue, todayLocal } from './storage.js'
import { Review } from './Review.jsx'
import { Books } from './Books.jsx'
import { PREF_DEFAULTS, loadPrefs, savePref } from './prefs.js'
import './backup.css'
import './drawer.css'

// 手势参数
const EDGE_GUARD = 20 // 从屏幕最左边缘约 20px 内开始的触摸不识别
const SWIPE_MIN = 60 // 横向至少划这么远
const SWIPE_RATIO = 1.5 // 横向距离必须明显大于纵向
const LONG_PRESS_MS = 500 // 超过这个时间视为长按，不切页

/** 切换图标 */
function SwitchIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.6" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <path d="M9.5 4.5v15" />
    </svg>
  )
}

/** 新建图标：小方框加铅笔 */
function NewIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.6" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true">
      <path d="M11 4.5H7a3 3 0 0 0-3 3V17a3 3 0 0 0 3 3h9.5a3 3 0 0 0 3-3v-4" />
      <path d="M17.5 3.5a1.8 1.8 0 0 1 2.5 2.5L12 14l-3.5 1 1-3.5z" />
    </svg>
  )
}

/** 设置图标（齿轮） */
function GearIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.6" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}


function SearchIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.2" />
      <path d="M15.6 15.6 20 20" />
    </svg>
  )
}
function NavChatIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M10.4 4.2h6.2A3.2 3.2 0 0 1 20 7.4v4.2a3.2 3.2 0 0 1-3.2 3.2h-1" />
      <path d="M4 9.4A3 3 0 0 1 7 6.4h4.6a3 3 0 0 1 3 3v4.2a3 3 0 0 1-3 3H7.9L4 19.6z" />
    </svg>
  )
}
function NavReviewIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
      <rect x="4.2" y="6.6" width="8.4" height="10.6" rx="2" transform="rotate(-14 8.4 11.9)" />
      <rect x="10.6" y="6.2" width="8.4" height="10.6" rx="2" transform="rotate(10 14.8 11.5)" />
    </svg>
  )
}
function NavShelfIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 4 20 8.1 12 12.2 4 8.1z" />
      <path d="M4 12.2 12 16.3 20 12.2" />
      <path d="M4 16.2 12 20.3 20 16.2" />
    </svg>
  )
}
function getDrawerWidth() {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;visibility:hidden;width:var(--drawer-w);'
  document.body.appendChild(probe)
  const width = probe.getBoundingClientRect().width
  probe.remove()
  return width
}

export function App() {
  /** 0 = 只看第一格（对话页），1 = 第二格（记录页）被拉出来 */
  const [pane, setPane] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  /** null = 不提示；否则 { never, days } */
  const [reminder, setReminder] = useState(null)
  /** 当前打开的条目；null 是新条目的空白对话 */
  const [entryId, setEntryId] = useState(null)
  /** 点新建时加 1，让对话页（含输入栏）整个重来 */
  const [chatKey, setChatKey] = useState(0)
  const [prefs, setPrefs] = useState(PREF_DEFAULTS)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewDue, setReviewDue] = useState(0)
  const [books, setBooks] = useState([])
  const [activeBookId, setActiveBookId] = useState(null)
  const [recordsView, setRecordsView] = useState('records')
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [newEntryBookId, setNewEntryBookId] = useState(null)
  const [readinessKey, setReadinessKey] = useState(0)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [recordsKey, setRecordsKey] = useState(0)
  /** @type {{current: {x:number,y:number,time:number} | null}} */
  const start = useRef(null)
  const viewportRef = useRef(null)
  const draggingRef = useRef(false)
  const searchInputRef = useRef(null)
  const searchAutoFocus = useRef(false)

  useEffect(() => {
    if (pane === 0) { searchAutoFocus.current = false; setSearchOpen(false); setQuery('') }
  }, [pane])

  useEffect(() => {
    if (recordsView === 'shelf' || activeBookId) { searchAutoFocus.current = false; setSearchOpen(false); setQuery('') }
  }, [recordsView, activeBookId])

  function toggleSearch() {
    if (searchOpen) { searchAutoFocus.current = false; setSearchOpen(false); setQuery('') }
    else { searchAutoFocus.current = true; setSearchOpen(true) }
  }

  async function refreshBooks() {
    try { setBooks(await getBooks()) } catch (_) { setBooks([]) }
  }

  async function refreshReviewDue() {
    try { setReviewDue((await getEntriesDue(todayLocal(), activeBookId ? { bookId: activeBookId } : {})).length) }
    catch (_) { setReviewDue(0) }
  }

  async function refreshReminder() {
    try {
      setReminder(await getBackupReminder())
    } catch (_) {
      setReminder(null)
    }
  }

  useEffect(() => {
    refreshReminder()
    refreshBooks()
    loadPrefs()
      .then(setPrefs)
      .catch(() => {})

    // 待解释但没有进行中请求的条目一律改成失败（生成被中断）：启动时、回到前台时各查一次
    const recover = () => recoverInterrupted().catch(() => {})
    recover()
    const onVisible = () => {
      if (document.visibilityState === 'visible') recover()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    refreshReviewDue()
    const unsubscribe = subscribe('*', refreshReviewDue)
    const onVisible = () => { if (document.visibilityState === 'visible') refreshReviewDue() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [activeBookId])

  function onSettingsDataChanged() {
    refreshBooks()
    refreshReviewDue()
    setRecordsKey((k) => k + 1)
  }

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    function onMove(event) {
      const point = event.touches[0]
      const origin = start.current
      if (!origin || settingsOpen || reviewOpen) return
      const dx = point.clientX - origin.x
      const dy = point.clientY - origin.y
      if (!draggingRef.current) {
        if (Math.abs(dx) <= 12 || Math.abs(dx) <= 1.2 * Math.abs(dy)) return
        draggingRef.current = true
        setDragging(true)
      }
      if (event.cancelable) event.preventDefault()
      setDragX(dx)
    }
    viewport.addEventListener('touchmove', onMove, { passive: false })
    return () => viewport.removeEventListener('touchmove', onMove)
  }, [settingsOpen, reviewOpen])

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    function updateKeyboardInset() {
      const inset = window.innerHeight - viewport.height
      document.documentElement.style.setProperty('--kb-h', inset > 120 ? inset + 'px' : '0px')
    }
    updateKeyboardInset()
    viewport.addEventListener('resize', updateKeyboardInset)
    return () => viewport.removeEventListener('resize', updateKeyboardInset)
  }, [])
  function onPref(name, value) {
    setPrefs((p) => ({ ...p, [name]: value }))
    savePref(name, value).catch(() => {})
  }

  function newEntry({ bookId = activeBookId } = {}) {
    setEntryId(null)
    setNewEntryBookId(bookId)
    setChatKey((k) => k + 1)
    setPane(0)
  }

  function closeSettings() {
    setSettingsOpen(false)
    setReadinessKey((key) => key + 1)
    refreshReminder() // 刚导出过的话，提示应当消失
  }

  function onTouchStart(e) {
    const t = e.touches[0]
    start.current =
      t.clientX < EDGE_GUARD
        ? null
        : { x: t.clientX, y: t.clientY, time: Date.now() }
  }

  function onTouchEnd(e) {
    const s = start.current
    start.current = null
    const wasDragging = draggingRef.current
    draggingRef.current = false
    if (!s || settingsOpen || reviewOpen) {
      setDragging(false)
      setDragX(0)
      return
    }
    const t = e.changedTouches[0]
    const dx = t.clientX - s.x
    const dy = t.clientY - s.y
    if (wasDragging) {
      const drawerW = getDrawerWidth()
      const sel = window.getSelection()
      const guarded = Date.now() - s.time > LONG_PRESS_MS || (sel && sel.toString())
      const fast = Math.abs(dx) / Math.max(1, Date.now() - s.time) > 0.35
      const passed = Math.abs(dx) > drawerW / 3 || fast
      const target = !guarded && passed ? (dx > 0 ? 1 : 0) : pane
      setDragging(false)
      requestAnimationFrame(() => { setPane(target); setDragX(0) })
      return
    }
    setDragging(false)
    if (Math.abs(dx) < SWIPE_MIN) return
    if (Math.abs(dx) < Math.abs(dy) * SWIPE_RATIO) return
    if (Date.now() - s.time > LONG_PRESS_MS) return
    const sel = window.getSelection()
    if (sel && sel.toString()) return // 正在选文字，不切页
    setPane(dx > 0 ? 1 : 0) // 右滑拉出第二格，左滑收回
  }

  function onTouchCancel() {
    start.current = null
    draggingRef.current = false
    setDragging(false)
    requestAnimationFrame(() => setDragX(0))
  }

  const activeBook = books.find((book) => book.id === activeBookId) || null
  const drawerWidth = getDrawerWidth()

  return (
    <div
      class="viewport"
      ref={viewportRef}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
    >
            <div
        class={dragging ? 'track track--dragging' : pane === 1 ? 'track track--open' : 'track'}
        style={{ transform: 'translateX(clamp(0px, ' + ((pane === 1 ? drawerWidth : 0) + dragX) + 'px, ' + drawerWidth + 'px))' }}
      >
        {/* 第一格：对话页 */}
        <section class="pane pane--chat">
          <div class="header">
            {activeBook ? (
              <button class="header__book-title" onClick={() => setPane(1)}>{activeBook.name}</button>
            ) : (
              <button class="icon-btn" aria-label={S.switchPanel} onClick={() => setPane(1)}>
                <SwitchIcon />
                {reviewDue > 0 && <span class="badge">{reviewDue}</span>}
              </button>
            )}
            <button class="icon-btn" aria-label={S.newEntry} onClick={() => newEntry({ bookId: null })}>
              <NewIcon />
            </button>
          </div>
          {reminder && (
            <div class="notice">
              {reminder.never
                ? S.backupReminderNever
                : fmt(S.backupReminderDays, { n: reminder.days })}
            </div>
          )}
          <Chat
            key={chatKey}
            entryId={entryId}
            dueCount={reviewDue}
            defaultBookId={newEntryBookId}
            readinessKey={readinessKey}
            books={books}
            onOpenEntry={setEntryId}
            onOpenSettings={() => setSettingsOpen(true)}
          />
          {pane === 1 && <div class="scrim" onClick={() => setPane(0)} />}
        </section>

        {/* 第二格：记录页（抽屉） */}
        <section class="pane pane--records">
          {recordsView === 'shelf' || activeBookId ? (
            <div class="drawer-head drawer-head--sub">
              <button type="button" class="icon-btn"
                aria-label={recordsView === 'shelf' ? S.bookBack : S.bookShelfBack}
                onClick={() => {
                  if (recordsView === 'shelf') setRecordsView('records')
                  else { setActiveBookId(null); setRecordsView('shelf') }
                }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M14.5 5.5 8 12l6.5 6.5" />
                </svg>
              </button>
              <span class="drawer-head__title">
                {recordsView === 'shelf' ? S.booksTitle : activeBook?.name}
              </span>
              <span class="drawer-head__sp" />
            </div>
          ) : (
            <div class="drawer-head">
              <span class="drawer-head__brand">{S.appWordmark}</span>
              <button type="button" class="icon-btn" aria-label={S.searchToggle}
                aria-expanded={searchOpen} onClick={toggleSearch}>
                <SearchIcon />
              </button>
            </div>
          )}

          {searchOpen && !activeBookId && recordsView === 'records' && (
            <div class="drawer-search">
              <SearchIcon />
              <input
                ref={(el) => {
                  searchInputRef.current = el
                  if (el && searchAutoFocus.current) {
                    searchAutoFocus.current = false
                    el.focus()
                  }
                }}
                type="search"
                value={query}
                aria-label={S.recordsSearch}
                placeholder={S.recordsSearch}
                onInput={(event) => setQuery(event.currentTarget.value)} />
            </div>
          )}

          <div class={recordsView === 'shelf' || activeBookId ? 'content' : 'content content--drawer'}>
            {recordsView === 'shelf' ? (
              <Books
                onClose={() => setRecordsView('records')}
                onOpenBook={(id) => { setActiveBookId(id); setRecordsView('records'); setEntryId(null) }}
                onChanged={() => { refreshBooks(); refreshReviewDue() }}
              />
            ) : (
              <div class="drawer-main">
                <nav class="drawer-nav">
                  <button type="button" class="nav-item"
                    onClick={() => { setPane(0); newEntry() }}>
                    <NavChatIcon />
                    <span class="nav-item__label">{S.navNew}</span>
                  </button>
                  <button type="button" class="nav-item"
                    aria-label={S.navReview}
                    onClick={() => setReviewOpen(true)}>
                    <NavReviewIcon />
                    <span class="nav-item__label">{S.navReview}</span>
                    {reviewDue > 0 && <span class="nav-item__count">{reviewDue}</span>}
                  </button>
                  <button type="button" class="nav-item"
                    onClick={() => setRecordsView('shelf')}>
                    <NavShelfIcon />
                    <span class="nav-item__label">{S.navShelf}</span>
                  </button>
                </nav>
                <div class="drawer-sec">{S.recordsSection}</div>
                <Records
                  query={query}
                  activeBookId={activeBookId}
                  onDueChanged={refreshReviewDue}
                  refreshKey={recordsKey}
                  onOpenEntry={(id) => { setEntryId(id); setPane(0) }}
                />
              </div>
            )}
          </div>
          <div class="footer">
            <button class="icon-btn" aria-label={S.openSettings}
              onClick={() => setSettingsOpen(true)}>
              <GearIcon />
            </button>
          </div>
        </section>
      </div>

      {settingsOpen && <Settings onClose={closeSettings} prefs={prefs} onPref={onPref} onDataChanged={onSettingsDataChanged} />}
      {reviewOpen && <Review dueCount={reviewDue} currentBookId={activeBookId} books={books} onClose={() => { setReviewOpen(false); refreshReviewDue() }} onChanged={refreshReviewDue} onOpenChat={async (id) => { const entry = await getEntry(id); setActiveBookId(entry?.bookId || null); setReviewOpen(false); setEntryId(id); setPane(0); refreshReviewDue() }} />}
    </div>
  )
}
