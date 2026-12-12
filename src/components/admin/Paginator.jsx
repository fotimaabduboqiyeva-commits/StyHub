import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { cx } from '../../lib/format.js'

/** 1 … 4 5 [6] 7 8 … 20: always the first, last and the neighbours of the current page. */
function pageList(page, pages) {
  const set = new Set([1, pages, page - 1, page, page + 1])
  if (page <= 3) [2, 3, 4].forEach((n) => set.add(n))
  if (page >= pages - 2) [pages - 1, pages - 2, pages - 3].forEach((n) => set.add(n))
  const sorted = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  const out = []
  sorted.forEach((n, i) => {
    if (i && n - sorted[i - 1] > 1) out.push(`gap-${n}`)
    out.push(n)
  })
  return out
}

export default function Paginator({ page, pageSize, total, sizes, onPage, onSize, label }) {
  const { t, num } = useI18n()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(total, page * pageSize)
  const btn =
    'flex h-9 min-w-[2.25rem] items-center justify-center rounded-full px-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <nav aria-label={label ?? t('admin.tab.users')} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted" role="status">
        {t('admin.page.range', { from: num(from), to: num(to), total: num(total) })}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className={cx(btn, 'hover:bg-cream')} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('admin.page.prev')}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        {pageList(page, pages).map((item) =>
          typeof item === 'string' ? (
            <span key={item} aria-hidden="true" className="px-1 text-muted">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={cx(btn, item === page ? 'bg-ink text-page' : 'hover:bg-cream')}
              aria-current={item === page ? 'page' : undefined}
              aria-label={t('admin.page.go', { page: item })}
              onClick={() => onPage(item)}
            >
              {num(item)}
            </button>
          ),
        )}
        <button type="button" className={cx(btn, 'hover:bg-cream')} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('admin.page.next')}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm text-muted">
        {t('admin.page.size')}
        <select className="field !w-auto !rounded-full !py-1.5 pr-8 text-sm" value={pageSize} onChange={(e) => onSize(Number(e.target.value))}>
          {sizes.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </nav>
  )
}
