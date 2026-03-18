"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import {
  EN_LOCALE,
  type Locale,
  type PersistedLocale,
  ZH_HANS_LOCALE,
  ZH_HANT_LOCALE,
  normalizeLocale,
  toTraditionalChinese,
} from "@/lib/locale"

interface I18nContextType {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (en: string, zh: string, zhTw?: string) => string
}

const I18nContext = createContext<I18nContextType>({
  locale: EN_LOCALE,
  setLocale: () => {},
  t: (en) => en,
})

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(EN_LOCALE)

  useEffect(() => {
    const saved = window.localStorage.getItem("gb_locale") as PersistedLocale | null
    setLocale(normalizeLocale(saved))
  }, [])

  useEffect(() => {
    window.localStorage.setItem("gb_locale", locale)
  }, [locale])

  const t = (en: string, zh: string, zhTw?: string) => {
    if (locale === EN_LOCALE) return en
    if (locale === ZH_HANT_LOCALE) return zhTw ?? toTraditionalChinese(zh)
    if (locale === ZH_HANS_LOCALE) return zh
    return zh
  }

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n() {
  return useContext(I18nContext)
}
