import { useId } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import CategoryIcon from '../ui/CategoryIcon.jsx'
import { useCategoriesCollapsed } from '../../hooks/useCategoriesCollapsed.js'
import { CATEGORIES } from '../../data/categories.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { usePageLocation } from '../../context/PageLocationContext.jsx'
import { NAV_ITEMS, isActivePath } from './nav.js'
import { cx } from '../../lib/format.js'

/** Primary + category navigation, shared by the desktop sidebar, tablet rail and drawer. */
export default function SidebarContent({ compact = false, onNavigate }) {
  const { pathname } = usePageLocation()
  const { t, categoryName } = useI18n()
  const [collapsed, toggleCollapsed] = useCategoriesCollapsed()
  const listId = useId()

  // An element, not a component, so the arrow keeps its identity and can animate.
  const chevron = (
    <ChevronDown
      size={16}
      aria-hidden="true"
      className={cx('shrink-0 transition-transform duration-300 motion-reduce:transition-none', collapsed && '-rotate-90')}
    />
  )

  const itemClass = (active) =>
    cx(
      'flex items-center rounded-2xl text-sm transition',
      compact ? 'h-11 w-11 justify-center' : 'gap-3 px-3 py-2.5',
      active ? 'bg-beige font-bold text-ink' : 'font-medium text-muted hover:bg-cream hover:text-ink',
    )

  const item = (to, label, icon, size) => {
    const active = isActivePath(pathname, to)
    return (
      <li key={to}>
        <Link
          to={to}
          className={itemClass(active)}
          aria-current={active ? 'page' : undefined}
          aria-label={compact ? label : undefined}
          title={compact ? label : undefined}
          onClick={onNavigate}
        >
          {icon(size)}
          {!compact && <span className="truncate">{label}</span>}
        </Link>
      </li>
    )
  }

  const list = cx('flex flex-col gap-0.5', compact && 'items-center')

  return (
    <>
      <nav aria-label={t('nav.main')}>
        <ul className={list}>
          {/* Profile is reached from the header avatar; only the mobile bottom tabs list it. */}
          {NAV_ITEMS.filter((nav) => nav.to !== '/profile').map((nav) =>
            item(nav.to, t(nav.labelKey), (size) => <nav.icon size={size} aria-hidden="true" />, 19),
          )}
        </ul>
      </nav>
      <nav aria-label={t('nav.categories')} className={cx('mt-5 border-t border-line pt-4', compact && 'flex flex-col items-center')}>
        {compact ? (
          <button
            type="button"
            className="icon-btn !h-9 !w-9 mb-1"
            aria-expanded={!collapsed}
            aria-controls={listId}
            aria-label={t('nav.categoriesToggle')}
            title={t('nav.categoriesToggle')}
            onClick={toggleCollapsed}
          >
            {chevron}
          </button>
        ) : (
          <h2 className="mb-1 font-sans text-[11px] font-bold uppercase tracking-[0.2em] text-muted">
            <button
              type="button"
              className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 uppercase tracking-[0.2em] transition hover:bg-cream hover:text-ink"
              aria-expanded={!collapsed}
              aria-controls={listId}
              title={t('nav.categoriesToggle')}
              onClick={toggleCollapsed}
            >
              <span>{t('nav.categories')}</span>
              {chevron}
            </button>
          </h2>
        )}
        {/* Folding animates the row height; "inert" keeps hidden links out of the tab order. */}
        <div
          id={listId}
          inert={collapsed ? '' : undefined}
          className={cx(
            'grid w-full transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none',
            collapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100',
          )}
        >
          <ul className={cx(list, 'min-h-0 overflow-hidden')}>
            {CATEGORIES.map((c) =>
              item(`/category/${c.slug}`, categoryName(c.slug), (size) => <CategoryIcon name={c.icon} size={size} />, 17),
            )}
          </ul>
        </div>
      </nav>
    </>
  )
}
