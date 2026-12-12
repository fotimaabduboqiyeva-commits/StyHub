import { useCallback, useEffect, useRef, useState } from 'react'
import { Ban, Loader2, LogIn, LogOut, RefreshCw, ScrollText, ShieldAlert, Trash2, UserCog, UserPlus, KeyRound } from 'lucide-react'
import EmptyState from '../ui/EmptyState.jsx'
import ErrorPanel from '../ui/ErrorPanel.jsx'
import Paginator from './Paginator.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { api, isAbort } from '../../lib/api.js'
import { formatDateTime } from '../../lib/datetime.js'

const GROUPS = ['all', 'auth', 'failed', 'admin']
const PAGE_SIZES = [10, 20, 50]

// Icon and colour per kind of entry. (Kinds come from the server; they are not dictionary keys.)
const AUTH = 'auth'
const KINDS = {
  'auth.register': { Icon: UserPlus, tone: 'ok' },
  'auth.login': { Icon: LogIn, tone: 'plain' },
  'auth.logout': { Icon: LogOut, tone: 'plain' },
  [`${AUTH}.login_failed`]: { Icon: ShieldAlert, tone: 'danger' },
  [`${AUTH}.login_blocked`]: { Icon: Ban, tone: 'danger' },
  [`${AUTH}.password_change`]: { Icon: KeyRound, tone: 'plain' },
  [`${AUTH}.delete_self`]: { Icon: Trash2, tone: 'danger' },
  'user.block': { Icon: Ban, tone: 'danger' },
  'user.unblock': { Icon: UserCog, tone: 'ok' },
  'user.role': { Icon: UserCog, tone: 'accent' },
  'user.password_reset': { Icon: KeyRound, tone: 'accent' },
  'user.delete': { Icon: Trash2, tone: 'danger' },
}
const TONE = {
  ok: 'bg-emerald-500/15 text-emerald-600',
  danger: 'bg-danger/10 text-danger',
  accent: 'bg-ink text-page',
  plain: 'bg-beige text-ink',
}

export default function AdminLog() {
  const { lang, t } = useI18n()
  const [group, setGroup] = useState('all')
  const [pageSize, setPageSize] = useState(20)
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(true)
  const run = useRef(null)

  useEffect(() => setPage(1), [group, pageSize])

  const load = useCallback(async () => {
    run.current?.abort()
    const mine = new AbortController()
    run.current = mine
    setRefreshing(true)
    setError(null)
    try {
      const res = await api(`/admin/activity?group=${group}&limit=${pageSize}&offset=${(page - 1) * pageSize}`, { signal: mine.signal })
      const pages = Math.max(1, Math.ceil(res.total / pageSize))
      if (page > pages) {
        setPage(pages)
        return
      }
      setData(res)
    } catch (failure) {
      if (isAbort(failure)) return
      setError(failure)
    }
    setRefreshing(false)
  }, [group, page, pageSize])

  useEffect(() => {
    load()
    return () => run.current?.abort()
  }, [load])

  const who = (entry) => (entry.user ? `@${entry.user.username}` : t('admin.log.unknownTarget'))

  const describe = (entry) => {
    const name = entry.target ? `@${entry.target.username}` : t('admin.log.unknownTarget')
    if (entry.kind === 'user.role') {
      const to = entry.details?.to === 'admin' ? 'admin.role.admin' : 'admin.role.user'
      return t('admin.action.user.role', { name, role: t(to) })
    }
    if (!(entry.kind in KINDS)) return `${entry.kind} ${name}`
    const text = entry.kind.startsWith('auth.') ? t(`admin.action.${entry.kind}`) : t(`admin.action.${entry.kind}`, { name })
    return entry.details?.google ? `${text} (${t('admin.log.google')})` : text
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={t('admin.tab.log')} className="flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition ${group === g ? 'bg-ink text-page' : 'bg-cream hover:bg-beige'}`}
            >
              {t(`admin.log.group.${g}`)}
            </button>
          ))}
        </div>
        <button type="button" className="btn-outline !min-h-0 !py-1.5" disabled={refreshing} onClick={load}>
          {refreshing ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
          {t('admin.refresh')}
        </button>
      </div>

      {error && <ErrorPanel error={error} onRetry={load} />}
      {!data ? (
        !error && (
          <div aria-busy="true" aria-label={t('common.loading')} className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-14 rounded-2xl" />
            ))}
          </div>
        )
      ) : data.entries.length === 0 ? (
        <EmptyState icon={ScrollText} title={t('admin.log.emptyTitle')} message={t('admin.log.emptyMessage')} />
      ) : (
        <>
          <ul className="divide-y divide-line rounded-3xl border border-line bg-surface">
            {data.entries.map((entry) => {
              const { Icon, tone } = KINDS[entry.kind] ?? { Icon: ScrollText, tone: 'plain' }
              return (
                <li key={entry.id} className="flex items-start gap-3 px-4 py-3">
                  <span aria-hidden="true" className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${TONE[tone]}`}>
                    <Icon size={16} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <p className="min-w-0 break-words text-sm">
                      <span className="font-bold">{who(entry)}</span> {describe(entry)}
                    </p>
                    <time dateTime={entry.at} className="shrink-0 text-xs text-muted">
                      {formatDateTime(lang, entry.at)}
                    </time>
                  </div>
                </li>
              )
            })}
          </ul>
          <Paginator page={page} pageSize={pageSize} total={data.total} sizes={PAGE_SIZES} onPage={setPage} onSize={setPageSize} label={t('admin.tab.log')} />
        </>
      )}
    </div>
  )
}
