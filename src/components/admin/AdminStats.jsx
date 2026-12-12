import { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  Activity,
  Ban,
  Bookmark,
  CalendarDays,
  Heart,
  LayoutGrid,
  Loader2,
  MessageSquareText,
  MessagesSquare,
  Radio,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import AdminInsights from './AdminInsights.jsx'
import BarChart from './BarChart.jsx'
import UserAvatar from '../people/UserAvatar.jsx'
import ErrorPanel from '../ui/ErrorPanel.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { api, isAbort } from '../../lib/api.js'
import { formatDateTime } from '../../lib/datetime.js'

// Four big numbers in the hero; the rest in three groups. `tone` picks the icon colour.
const HERO = [
  { key: 'users', Icon: Users, sub: 'newToday', spark: 'registrationsByDay' },
  { key: 'online', Icon: Radio, live: true },
  { key: 'active24h', Icon: Activity, share: true },
  { key: 'messages', Icon: MessagesSquare, sub: 'messagesToday', spark: 'messagesByDay' },
]

// What is not already in the hero (new today and messages today sit under their hero numbers).
const GROUPS = [
  {
    id: 'people',
    items: [
      { key: 'admins', Icon: ShieldCheck },
      { key: 'blocked', Icon: Ban, tone: 'danger' },
      { key: 'new7d', Icon: UserPlus },
      { key: 'active7d', Icon: CalendarDays },
      { key: 'follows', Icon: UserCheck },
    ],
  },
  {
    id: 'content',
    items: [
      { key: 'likes', Icon: Heart },
      { key: 'saved', Icon: Bookmark },
      { key: 'boards', Icon: LayoutGrid },
      { key: 'comments', Icon: MessageSquareText },
    ],
  },
]

const P = 'rgb(var(--c-primary))'
const TONES = {
  primary: { color: P, bg: 'color-mix(in srgb, rgb(var(--c-primary)) 13%, transparent)' },
  danger: { color: '#dc2626', bg: 'rgb(220 38 38 / 0.12)' },
  live: { color: '#059669', bg: 'rgb(16 185 129 / 0.16)' },
}
const RANKS = ['#d4a72c', '#9aa3ad', '#b8793f']

/** Counts up to `value` once it appears (instantly when the person prefers less motion). */
function CountUp({ value }) {
  const { num } = useI18n()
  const [shown, setShown] = useState(0)
  const first = useRef(true)
  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (still || !value) {
      setShown(value)
      return undefined
    }
    const from = first.current ? 0 : shown
    first.current = false
    const start = performance.now()
    let frame
    const tick = (now) => {
      const k = Math.min(1, (now - start) / 900)
      setShown(Math.round(from + (value - from) * (1 - (1 - k) ** 3)))
      if (k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return <>{num(shown)}</>
}

/** A tiny area line for the hero tiles. */
function Sparkline({ data }) {
  const id = useId()
  const values = data.map((d) => d.count)
  const max = Math.max(1, ...values)
  const W = 120
  const H = 36
  const step = W / Math.max(values.length - 1, 1)
  const pts = values.map((v, i) => [i * step, H - 3 - (v / max) * (H - 8)])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-9 w-full" aria-hidden="true" preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function IconChip({ Icon, tone = 'primary', big = false }) {
  const c = TONES[tone]
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-2xl ${big ? 'h-11 w-11' : 'h-9 w-9'}`}
      style={{ color: c.color, background: c.bg }}
    >
      <Icon size={big ? 20 : 17} />
    </span>
  )
}

export default function AdminStats() {
  const { lang, t, num } = useI18n()
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(true)

  const load = useCallback(async (signal) => {
    setRefreshing(true)
    setError(null)
    try {
      setStats(await api('/admin/stats', { signal }))
    } catch (failure) {
      if (isAbort(failure)) return
      setError(failure)
    }
    setRefreshing(false)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  if (!stats) {
    return error ? (
      <ErrorPanel error={error} onRetry={() => load()} />
    ) : (
      <div aria-busy="true" aria-label={t('common.loading')} className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
        <div className="skeleton h-56 rounded-3xl" />
      </div>
    )
  }

  const { totals } = stats
  const topFollowers = Math.max(1, ...stats.topUsers.map((u) => u.followers))
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted" role="status">
          {t('admin.generatedAt', { time: formatDateTime(lang, stats.generatedAt) })}
        </p>
        <button type="button" className="btn-outline !min-h-0 !py-1.5" disabled={refreshing} onClick={() => load()}>
          {refreshing ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
          {t('admin.refresh')}
        </button>
      </div>
      {error && <ErrorPanel error={error} onRetry={() => load()} />}

      <section
        className="relative overflow-hidden rounded-[2rem] p-4 text-white shadow-lift sm:p-6"
        style={{ background: 'linear-gradient(135deg, rgb(var(--c-primary)) 0%, color-mix(in srgb, rgb(var(--c-primary)) 52%, #000) 100%)' }}
      >
        <dl className="relative grid grid-cols-2 gap-3 lg:grid-cols-4">
          {HERO.map(({ key, Icon, sub, spark, live, share }, i) => (
            <div
              key={key}
              className="animate-page min-w-0 rounded-3xl border border-white/20 bg-white/[0.12] p-4 backdrop-blur-md"
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20">
                  <Icon size={18} aria-hidden="true" />
                  {live && totals.online > 0 && (
                    <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-80" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-300 ring-2 ring-white/40" />
                    </span>
                  )}
                </span>
                <dt className="min-w-0 truncate text-sm font-semibold text-white/80">{t(`admin.stat.${key}`)}</dt>
              </div>
              <dd className="mt-3">
                <span className="block font-serif text-5xl font-semibold leading-none tracking-tight sm:text-6xl">
                  <CountUp value={totals[key] ?? 0} />
                </span>
                {sub && (
                  <span className="mt-2.5 inline-flex max-w-full items-center rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
                    <span className="truncate">+{num(totals[sub] ?? 0)} {t(`admin.stat.${sub}`).toLowerCase()}</span>
                  </span>
                )}
                {share && (
                  <span className="mt-3 block">
                    <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-white/20">
                      <span
                        className="block h-full rounded-full bg-white transition-all duration-1000"
                        style={{ width: `${totals.users ? Math.round((totals.active24h / totals.users) * 100) : 0}%` }}
                      />
                    </span>
                    <span className="mt-1.5 block text-xs font-bold text-white/80">
                      {totals.users ? Math.round((totals.active24h / totals.users) * 100) : 0}%
                    </span>
                  </span>
                )}
                {spark && <span className="mt-2 block"><Sparkline data={stats[spark]} /></span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {GROUPS.map((group) => (
        <section key={group.id} aria-labelledby={`group-${group.id}`}>
          <h2 id={`group-${group.id}`} className="mb-3 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-muted">
            {t(`admin.group.${group.id}`)}
            <span aria-hidden="true" className="h-px flex-1 bg-line" />
          </h2>
          <dl className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${group.items.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-5'}`}>
            {group.items.map(({ key, Icon, tone }) => (
              <div
                key={key}
                className="group flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-3.5 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
              >
                <IconChip Icon={Icon} tone={tone} />
                <div className="min-w-0">
                  <dt className="truncate text-xs font-semibold text-muted">{t(`admin.stat.${key}`)}</dt>
                  <dd className="font-serif text-3xl font-semibold leading-tight">
                    <CountUp value={totals[key] ?? 0} />
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </section>
      ))}

      <div className="grid gap-4 lg:grid-cols-2">
        <BarChart
          data={stats.registrationsByDay}
          title={t('admin.chart.registrations')}
          total={num(stats.registrationsByDay.reduce((s, d) => s + d.count, 0))}
          desc={t('admin.chart.desc', { total: stats.registrationsByDay.reduce((s, d) => s + d.count, 0) })}
        />
        <BarChart
          data={stats.messagesByDay}
          title={t('admin.chart.messages')}
          total={num(stats.messagesByDay.reduce((s, d) => s + d.count, 0))}
          desc={t('admin.chart.desc', { total: stats.messagesByDay.reduce((s, d) => s + d.count, 0) })}
          tone="soft"
        />
      </div>

      <section aria-labelledby="top-users">
        <h2 id="top-users" className="mb-3 text-3xl">
          {t('admin.topUsers')}
        </h2>
        {stats.topUsers.length === 0 ? (
          <p className="rounded-2xl bg-cream px-4 py-4 text-sm text-muted">{t('admin.noTopUsers')}</p>
        ) : (
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {stats.topUsers.map((u, i) => (
              <li key={u.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 shadow-soft">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ background: RANKS[i] || 'rgb(var(--c-muted))' }}
                >
                  {i + 1}
                </span>
                <UserAvatar user={u} showOnline={false} />
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{u.displayName}</span>
                  <p className="truncate text-xs text-muted">@{u.username}</p>
                  <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-cream">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(8, (u.followers / topFollowers) * 100)}%`, background: 'linear-gradient(90deg, rgb(var(--c-primary)), color-mix(in srgb, rgb(var(--c-primary)) 55%, #fff))' }} />
                  </div>
                </div>
                <span className="shrink-0 text-xs font-semibold">{t('people.followersCount', { count: u.followers })}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <AdminInsights stats={stats} />
    </div>
  )
}
