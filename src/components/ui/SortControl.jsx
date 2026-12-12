import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'

export const SORT_OPTIONS = [
  { value: 'popular', label: msg('sort.popular') },
  { value: 'newest', label: msg('sort.newest') },
]

export default function SortControl({ value, onChange, options = SORT_OPTIONS, label }) {
  const { t, tx } = useI18n()

  return (
    <div role="group" aria-label={label ?? t('sort.by')} className="inline-flex w-fit shrink-0 rounded-full border border-line bg-surface p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cx(
            'min-h-[2rem] rounded-full px-3.5 text-sm font-semibold transition sm:px-4',
            value === option.value ? 'bg-ink text-page' : 'text-muted hover:text-ink',
          )}
        >
          {tx(option.label)}
        </button>
      ))}
    </div>
  )
}
