import { Capacitor, registerPlugin } from '@capacitor/core'

const THEME_COLORS = {
  light: '#e3d7bf',
  dark: '#141210',
  mist: '#f2f1ed',
}

export const THEME_MODES = ['system', 'light', 'dark', 'mist']

const ThemeBars = registerPlugin('ThemeBars')

function effectiveTheme(mode) {
  const theme = mode === 'light' || mode === 'dark' || mode === 'mist' ? mode : 'system'
  if (theme !== 'system') return theme
  return isSystemDark() ? 'dark' : 'light'
}

function isSystemDark() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** 把当前生效主题的状态栏底色与图标深浅下发给安卓壳（浅色/深色/素笺/跟随系统都走这里） */
function syncNativeBars(theme) {
  if (!Capacitor.isNativePlatform()) return
  try {
    ThemeBars.set({ color: THEME_COLORS[theme], lightIcons: theme === 'dark' }).catch(() => {})
  } catch (_) {}
}

export function applyTheme(mode) {
  const theme = mode === 'light' || mode === 'dark' || mode === 'mist' ? mode : 'system'
  const root = document.documentElement

  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme

  root.style.colorScheme = theme === 'dark' ? 'dark' : theme === 'system' ? '' : 'light'

  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    const target = theme === 'system'
      ? (meta.media.includes('dark') ? 'dark' : 'light')
      : theme
    meta.content = THEME_COLORS[target]
  })

  syncNativeBars(effectiveTheme(theme))
}

// 跟随系统时，系统深浅切换（含安卓壳里系统切夜间模式）要同步状态栏底色与图标
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.__vocabThemeMediaBound) {
  window.__vocabThemeMediaBound = true
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => {
    if (!document.documentElement.dataset.theme) applyTheme('system')
  }
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange)
  else if (typeof mq.addListener === 'function') mq.addListener(onChange)
}