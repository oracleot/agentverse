import {useLayoutEffect, useState} from 'react'

export function useUiTheme() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('agentverse.ui-theme')
      if (saved === 'dark' || saved === 'light') return saved
    } catch { /* Use the system preference when storage is unavailable. */ }
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  })
  useLayoutEffect(() => {
    document.documentElement.dataset.uiTheme = theme
    try {localStorage.setItem('agentverse.ui-theme', theme)} catch { /* Keep the session preference. */ }
  }, [theme])
  return [theme, () => setTheme(value => value === 'dark' ? 'light' : 'dark')] as const
}
