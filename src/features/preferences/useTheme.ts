import { createContext, useContext } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'
export type CorbelPalette = 'mono' | 'ocean' | 'sage' | 'pastel'

export const CORBEL_PALETTES: readonly CorbelPalette[] = ['mono', 'ocean', 'sage', 'pastel']

export interface ThemeContextValue {
  theme: ThemeMode
  resolvedTheme: ResolvedTheme
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
  palette: CorbelPalette
  setPalette: (palette: CorbelPalette) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used inside ThemeProvider')
  }
  return context
}
