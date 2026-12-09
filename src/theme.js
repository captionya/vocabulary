const THEME_COLORS = { light: '#efe7d3', dark: '#151412' }

export function applyTheme(mode) {
  const theme = mode === 'light' || mode === 'dark' ? mode : 'system'
  const root = document.documentElement

  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme

  root.style.colorScheme = theme === 'system' ? '' : theme

  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    const target = theme === 'system'
      ? (meta.media.includes('dark') ? 'dark' : 'light')
      : theme
    meta.content = THEME_COLORS[target]
  })
}
