import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { LANG_KEY, readStorage, writeStorage } from '../lib/storage.js'
import * as core from './core.js'

const I18nContext = createContext(null)

const currentLanguage = () => core.resolveLanguage(readStorage(LANG_KEY), window.navigator.language)

export function I18nProvider({ children }) {
  // index.html already put the same answer on <html lang> before React started.
  const [lang, setLang] = useState(currentLanguage)

  useLayoutEffect(() => {
    document.documentElement.lang = lang
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', core.translate(lang, 'meta.description'))
  }, [lang])

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === LANG_KEY || event.key === null) setLang(currentLanguage())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Only an explicit choice is saved; until then the browser's language is followed.
  const setLanguage = useCallback((next) => {
    if (!core.isLanguage(next)) return
    writeStorage(LANG_KEY, next)
    setLang(next)
  }, [])

  const value = useMemo(() => {
    const t = (key, params) => core.translate(lang, key, params)
    return {
      lang,
      setLanguage,
      t,
      /** Plain text passes through; a `msg()` descriptor is translated. */
      tx: (text) => (text?.i18n ? t(text.i18n, text.params) : text),
      /** Like `t`, but placeholders may be elements: returns an array of nodes. */
      rich: (key, params) =>
        t(key)
          .split(/(\{\w+\})/)
          .map((part) => {
            const name = part.slice(1, -1)
            return part.startsWith('{') && name in params ? params[name] : part
          }),
      num: (n) => core.formatNumber(lang, n),
      formatCount: (n) => core.formatCount(lang, n),
      timeAgo: (timestamp) => core.formatTimeAgo(lang, timestamp),
      list: (items) => core.formatList(lang, items),
      categoryName: (slug) => core.categoryName(lang, slug),
    }
  }, [lang, setLanguage])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n must be used inside I18nProvider')
  return value
}
