import { Link } from 'react-router-dom'
import { usePageLocation } from '../../context/PageLocationContext.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import NavIcon from './NavIcon.jsx'
import { NAV_ITEMS, isActivePath } from './nav.js'
import { cx } from '../../lib/format.js'

export default function BottomTabs() {
  const { pathname } = usePageLocation()
  const { t } = useI18n()

  return (
    <nav aria-label={t('nav.tabs')} className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md md:hidden">
      <ul className="grid grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const { to, labelKey } = item
          const active = isActivePath(pathname, to)
          return (
            <li key={to} className="min-w-0">
              <Link
                to={to}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex flex-col items-center gap-0.5 px-0.5 py-2 text-[10.5px] font-semibold transition',
                  active ? 'text-ink' : 'text-muted',
                )}
              >
                <span className={cx('flex h-7 w-12 items-center justify-center rounded-full transition', active && 'bg-beige')}>
                  <NavIcon item={item} size={19} />
                </span>
                <span className="max-w-full truncate">{t(labelKey)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
