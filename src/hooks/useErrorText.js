import { useCallback } from 'react'
import { useI18n } from '../i18n/I18nContext.jsx'
import { errorKey } from '../lib/validation.js'

/** Turns an ApiError into text in the active language (never shows the server's English message). */
export function useErrorText() {
  const { t } = useI18n()
  return useCallback(
    (error) => {
      if (error?.code === 'too_many_attempts' && error.retryAfter > 0) {
        return t('account.error.tooManyWait', { count: Math.min(Math.ceil(error.retryAfter / 60), 999) })
      }
      return t(errorKey(error))
    },
    [t],
  )
}
