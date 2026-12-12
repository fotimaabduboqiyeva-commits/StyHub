import { Link } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { cx } from '../../lib/format.js'

export default function Logo({ compact = false, className }) {
  const { t } = useI18n()
  return (
    <Link
      to="/"
      aria-label={t('nav.homeLink')}
      className={cx('inline-flex items-center rounded-lg font-serif font-bold leading-none', className)}
    >
      {compact ? (
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-ink text-2xl text-page">S</span>
      ) : (
        <span className="text-[1.65rem] tracking-[0.14em]">
          STYLE<span className="text-accent">HUB</span>
        </span>
      )}
    </Link>
  )
}
