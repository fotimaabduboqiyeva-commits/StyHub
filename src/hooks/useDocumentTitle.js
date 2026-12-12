import { useEffect } from 'react'
import { useI18n } from '../i18n/I18nContext.jsx'

export function useDocumentTitle(title) {
  const { lang, t } = useI18n()
  const next = title ? `${title} · STYLEHUB` : t('meta.title')

  // `lang` makes the page and a preview on top of it re-apply in order, even if one title is unchanged.
  useEffect(() => {
    const previous = document.title
    document.title = next
    // Restores the page's title when the preview on top of it closes.
    return () => {
      document.title = previous
    }
  }, [next, lang])
}
