import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { isPalette, paletteById } from '../lib/palettes.js'
import { PALETTE_KEY, readStorage, THEME_KEY, writeStorage } from '../lib/storage.js'

const ThemeContext = createContext(null)

export function ThemeProvider({ children }) {
  // index.html already applied the right class before React started.
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  // index.html also applied the colour theme (data-theme) before React started.
  const [palette, setPaletteState] = useState(() =>
    isPalette(document.documentElement.dataset.theme) ? document.documentElement.dataset.theme : 'warm',
  )

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    const colours = paletteById(palette)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? colours.pageDark : colours.page)
  }, [dark, palette])

  const setPalette = useCallback((id) => {
    if (!isPalette(id)) return
    if (id === 'warm') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = id
    writeStorage(PALETTE_KEY, id)
    setPaletteState(id)
  }, [])

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== PALETTE_KEY || !isPalette(event.newValue)) return
      if (event.newValue === 'warm') delete document.documentElement.dataset.theme
      else document.documentElement.dataset.theme = event.newValue
      setPaletteState(event.newValue)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Follow the operating system until the user makes an explicit choice.
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!query?.addEventListener) return undefined
    const onChange = (event) => {
      if (!readStorage(THEME_KEY)) setDark(event.matches)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const toggle = useCallback(() => {
    const next = !document.documentElement.classList.contains('dark')
    writeStorage(THEME_KEY, next ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', next)
    setDark(next)
  }, [])

  const value = useMemo(() => ({ dark, toggle, palette, setPalette }), [dark, toggle, palette, setPalette])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
