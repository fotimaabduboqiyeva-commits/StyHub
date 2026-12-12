import { RefreshCw, TriangleAlert } from 'lucide-react'
import { useErrorText } from '../../hooks/useErrorText.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { cx } from '../../lib/format.js'

/** A failed request, in words, with a Retry button. */
export default function ErrorPanel({ error, onRetry, className }) {
  const { t } = useI18n()
  const errorText = useErrorText()
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col items-center gap-3 rounded-3xl border border-dashed border-danger/40 bg-danger/5 px-6 py-10 text-center',
        className,
      )}
    >
      <TriangleAlert size={26} className="text-danger" aria-hidden="true" />
      <p className="max-w-md text-sm font-medium">{errorText(error)}</p>
      {onRetry && (
        <button type="button" className="btn-outline" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" />
          {t('common.retry')}
        </button>
      )}
    </div>
  )
}
