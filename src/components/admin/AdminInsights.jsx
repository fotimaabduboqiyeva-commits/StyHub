import { Bookmark, Clock, Database, Heart, Server } from 'lucide-react'
import { CATEGORIES } from '../../data/categories.js'
import { imageById } from '../../data/library.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { thumbUrl } from '../../lib/images.js'

const GRADIENT = 'linear-gradient(90deg, rgb(var(--c-primary)), color-mix(in srgb, rgb(var(--c-primary)) 55%, #fff))'

function Card({ title, children, className = '' }) {
  return (
    <section className={`min-w-0 rounded-3xl border border-line bg-surface p-4 shadow-soft sm:p-5 ${className}`}>
      <h3 className="mb-3 text-2xl">{title}</h3>
      {children}
    </section>
  )
}

/** Ranked pictures: thumbnail, title and how many people liked/saved it. */
function PictureList({ title, Icon, items }) {
  const { t, num } = useI18n()
  const rows = items.map((item) => ({ ...item, image: imageById(item.id) })).filter((row) => row.image).slice(0, 5)
  return (
    <Card title={title}>
      {rows.length === 0 ? (
        <p className="rounded-2xl bg-cream px-4 py-4 text-sm text-muted">{t('admin.top.empty')}</p>
      ) : (
        <ol className="space-y-2.5">
          {rows.map(({ id, count, image }, i) => (
            <li key={id} className="flex items-center gap-3">
              <span className="w-4 text-center text-xs font-bold text-muted">{i + 1}</span>
              <img src={thumbUrl(image.photo)} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{image.title}</p>
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-cream px-2.5 py-1 text-xs font-bold">
                <Icon size={13} aria-hidden="true" />
                {num(count)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex justify-between gap-2 text-sm">
            <span className="truncate font-semibold">{r.label}</span>
            <span className="shrink-0 font-bold text-muted">{r.text ?? r.value}</span>
          </div>
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-cream">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(r.value ? 4 : 0, (r.value / max) * 100)}%`, background: GRADIENT }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function duration(seconds) {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`].filter(Boolean).join(' ')
}

function bytes(n) {
  if (n === null || n === undefined) return '–'
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export default function AdminInsights({ stats }) {
  const { t, num } = useI18n()
  const { totals } = stats
  const people = Math.max(1, totals.users)

  // Category popularity: every like or save of a library picture counts for its category.
  const perCategory = new Map()
  for (const list of [stats.topLiked, stats.topSaved]) {
    for (const { id, count } of list) {
      const image = imageById(id)
      if (image?.category) perCategory.set(image.category, (perCategory.get(image.category) ?? 0) + count)
    }
  }
  const categoryRows = CATEGORIES.map((c) => ({ label: t(`category.${c.slug}.name`), value: perCategory.get(c.slug) ?? 0 }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 6)

  const hourMax = Math.max(1, ...stats.messagesByHour.map((h) => h.count))
  const engagedShare = Math.round((stats.engagedUsers / people) * 100)
  const avg = (n) => (n / people).toFixed(1)
  const providers = [
    { label: t('admin.signin.password'), value: stats.providers.password },
    { label: t('admin.signin.google'), value: stats.providers.google },
  ]

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <PictureList title={t('admin.top.liked')} Icon={Heart} items={stats.topLiked} />
        <PictureList title={t('admin.top.saved')} Icon={Bookmark} items={stats.topSaved} />
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          { label: t('admin.insight.engaged'), value: `${num(stats.engagedUsers)}`, hint: `${engagedShare}%` },
          { label: t('admin.insight.avgLikes'), value: avg(totals.likes) },
          { label: t('admin.insight.avgFollows'), value: avg(totals.follows) },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-line bg-surface px-4 py-4 shadow-soft">
            <dt className="text-xs font-semibold text-muted">{card.label}</dt>
            <dd className="mt-1 flex items-baseline gap-2">
              <span className="font-serif text-4xl font-semibold leading-none">{card.value}</span>
              {card.hint && <span className="text-sm font-bold text-muted">{card.hint}</span>}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('admin.categories')}>
          {categoryRows.length === 0 ? <p className="rounded-2xl bg-cream px-4 py-4 text-sm text-muted">{t('admin.top.empty')}</p> : <Bars rows={categoryRows} />}
        </Card>
        <Card title={t('admin.chart.hours')}>
          <div role="img" aria-label={t('admin.chart.hours')} className="flex h-36 items-end gap-[3px]">
            {stats.messagesByHour.map((h) => (
              <div key={h.hour} title={`${String(h.hour).padStart(2, '0')}:00 (UTC): ${h.count}`} className="flex h-full flex-1 items-end">
                <div
                  className="w-full rounded-t-md"
                  style={{ height: `${h.count ? Math.max(6, (h.count / hourMax) * 100) : 2}%`, background: h.count ? GRADIENT : 'rgb(var(--c-line))' }}
                />
              </div>
            ))}
          </div>
          <div aria-hidden="true" className="mt-1.5 flex justify-between text-[10px] font-semibold text-muted">
            <span>00</span>
            <span>06</span>
            <span>12</span>
            <span>18</span>
            <span>23</span>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('admin.signin')}>
          <Bars rows={providers.map((p) => ({ ...p, text: `${num(p.value)} · ${Math.round((p.value / people) * 100)}%` }))} />
        </Card>
        <Card title={t('admin.system')}>
          <dl className="grid grid-cols-3 gap-3 text-sm">
            {[
              { Icon: Clock, label: t('admin.system.uptime'), value: duration(stats.system.uptimeSeconds) },
              { Icon: Database, label: t('admin.system.db'), value: bytes(stats.system.dbBytes) },
              { Icon: Server, label: t('admin.system.node'), value: stats.system.node },
            ].map(({ Icon, label, value }) => (
              <div key={label} className="min-w-0 rounded-2xl bg-cream px-3 py-3">
                <Icon size={16} aria-hidden="true" className="mb-1.5 text-muted" />
                <dt className="truncate text-xs font-semibold text-muted">{label}</dt>
                <dd className="mt-0.5 truncate font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </div>
  )
}
