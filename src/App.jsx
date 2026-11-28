import { useRef, useState } from 'preact/hooks'
import { S } from './strings.js'

/* global __APP_VERSION__ */
/** @type {string} 构建时由 vite.config.js 注入 */
const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'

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

/** 设置页（步骤 1 里只有版本号） */
function Settings({ onClose }) {
  return (
    <div class="overlay">
      <div class="header">
        <button class="icon-btn icon-btn--text" onClick={onClose}>
          {S.close}
        </button>
        <span class="header__title">{S.settingsTitle}</span>
        <span class="icon-btn" />
      </div>
      <div class="content">
        <div class="row">
          <span>{S.version}</span>
          <span class="row__value">{VERSION}</span>
        </div>
      </div>
    </div>
  )
}

export function App() {
  /** 0 = 第一格（对话页），1 = 第二格（记录页） */
  const [pane, setPane] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  /** @type {{current: {x:number,y:number,time:number} | null}} */
  const start = useRef(null)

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
    if (!s || settingsOpen) return
    const t = e.changedTouches[0]
    const dx = t.clientX - s.x
    const dy = t.clientY - s.y
    if (Math.abs(dx) < SWIPE_MIN) return
    if (Math.abs(dx) < Math.abs(dy) * SWIPE_RATIO) return
    if (Date.now() - s.time > LONG_PRESS_MS) return
    const sel = window.getSelection()
    if (sel && sel.toString()) return // 正在选文字，不切页
    setPane(dx > 0 ? 1 : 0) // 右滑到第二格，左滑回第一格
  }

  function onTouchCancel() {
    start.current = null
  }

  const reviewDue = 0 // 步骤 1 先固定为 0，M3 再接真实数据

  return (
    <div
      class="viewport"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
    >
      <div class="track" style={{ transform: `translateX(${pane * 100}%)` }}>
        {/* 第一格：对话页 */}
        <section class="pane pane--chat">
          <div class="header">
            <button class="icon-btn" aria-label={S.switchPanel}
              onClick={() => setPane(1)}>
              <SwitchIcon />
              {reviewDue > 0 && <span class="badge">{reviewDue}</span>}
            </button>
            <button class="icon-btn" aria-label={S.newEntry}>
              <NewIcon />
            </button>
          </div>
          <div class="content">
            <div class="empty">{S.chatEmpty}</div>
          </div>
        </section>

        {/* 第二格：记录页 */}
        <section class="pane pane--records">
          <div class="header">
            <button class="icon-btn" aria-label={S.switchPanel}
              onClick={() => setPane(0)}>
              <SwitchIcon />
            </button>
            <span class="header__title">{S.recordsTitle}</span>
            <button class="icon-btn icon-btn--text"
              onClick={() => setSettingsOpen(true)}>
              {S.openSettings}
            </button>
          </div>
          <div class="content">
            <div class="empty">{S.recordsEmpty}</div>
          </div>
        </section>
      </div>

      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
