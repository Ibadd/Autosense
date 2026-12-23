import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ThemeContext,
  type CorbelPalette,
  type ResolvedTheme,
  type ThemeContextValue,
  type ThemeMode,
} from '@/features/preferences/useTheme'

const THEME_STORAGE_KEY = 'autosense:theme'
const PALETTE_STORAGE_KEY = 'autosense:palette'

function readStoredTheme(): ThemeMode {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (value === 'light' || value === 'dark' || value === 'system') {
      return value
    }
  } catch {
    // Ignore storage errors
  }
  return 'system'
}

function readStoredPalette(): CorbelPalette {
  try {
    const value = window.localStorage.getItem(PALETTE_STORAGE_KEY)
    if (value === 'mono' || value === 'ocean' || value === 'sage' || value === 'pastel') {
      return value
    }
  } catch {
    // Ignore storage errors
  }
  return 'mono'
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

function applyThemeToDocument(resolved: ResolvedTheme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.add('cb')
  root.classList.toggle('dark', resolved === 'dark')
  root.classList.toggle('light', resolved === 'light')
  root.setAttribute('data-theme', resolved)
  root.style.colorScheme = resolved
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readStoredTheme)
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme)
  const [palette, setPaletteState] = useState<CorbelPalette>(readStoredPalette)

  const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme

  useEffect(() => {
    applyThemeToDocument(resolvedTheme)
  }, [resolvedTheme])

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('cb')
    root.setAttribute('data-palette', palette)
  }, [palette])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light')
    }
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    const nextResolved: ResolvedTheme = nextTheme === 'system' ? getSystemTheme() : nextTheme
    applyThemeToDocument(nextResolved)
    setThemeState(nextTheme)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
  }, [resolvedTheme, setTheme])

  const setPalette = useCallback((nextPalette: CorbelPalette) => {
    setPaletteState(nextPalette)
    try {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, nextPalette)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      toggleTheme,
      palette,
      setPalette,
    }),
    [theme, resolvedTheme, setTheme, toggleTheme, palette, setPalette],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
