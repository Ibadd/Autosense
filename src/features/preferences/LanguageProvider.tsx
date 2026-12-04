import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  LanguageContext,
  type LanguageContextValue,
} from '@/features/preferences/useLanguage'
import { translations, type AppLanguage } from '@/lib/i18n/translations'

const LANGUAGE_STORAGE_KEY = 'autosense:language'

function readStoredLanguage(): AppLanguage {
  try {
    const value = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (value === 'en' || value === 'id') {
      return value
    }
  } catch {
    // Ignore storage errors
  }
  return 'en'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(readStoredLanguage)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const setLanguage = useCallback((nextLang: AppLanguage) => {
    setLanguageState(nextLang)
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'id' : 'en')
  }, [language, setLanguage])

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t: translations[language],
    }),
    [language, setLanguage, toggleLanguage],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}
