const THEME_COLORS = {
  light: '#ede6d8',
  dark: '#141210',
  mist: '#f2f1ed',
}

export const THEME_MODES = ['system', 'light', 'dark', 'mist']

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
}
