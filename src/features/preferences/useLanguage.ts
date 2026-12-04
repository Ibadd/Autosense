import { createContext, useContext } from 'react'
import type { AppLanguage, Translations } from '@/lib/i18n/translations'

export interface LanguageContextValue {
  language: AppLanguage
  setLanguage: (lang: AppLanguage) => void
  toggleLanguage: () => void
  t: Translations
}

export const LanguageContext = createContext<LanguageContextValue | null>(null)

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error('useLanguage must be used inside LanguageProvider')
  }
  return context
}
