import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Ban, KeyRound, Loader2, RotateCcw, Search, ShieldCheck, ShieldOff, Trash2, Users } from 'lucide-react'
import Paginator from './Paginator.jsx'
import UserAvatar from '../people/UserAvatar.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import ErrorPanel from '../ui/ErrorPanel.jsx'
import Modal from '../ui/Modal.jsx'
import TextField from '../ui/TextField.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useUI } from '../../context/UIContext.jsx'
import { useErrorText } from '../../hooks/useErrorText.js'
import { useDebounced } from '../../hooks/usePagedList.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'
import { api, isAbort } from '../../lib/api.js'
import { formatDate, formatDateTime } from '../../lib/datetime.js'
import { cx } from '../../lib/format.js'
import { LIMITS, passwordProblem } from '../../lib/validation.js'

const PAGE_SIZES = [5, 10, 20, 50]
const SORTS = ['newest', 'oldest', 'name', 'seen', 'followers']

function Badge({ tone, children }) {
  return (
    <span
      className={cx(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold',
        tone === 'danger' && 'bg-danger/15 text-danger',
        tone === 'accent' && 'bg-ink text-page',
        tone === 'ok' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        tone === 'plain' && 'bg-beige text-ink',
      )}
    >
      {children}
    </span>
  )
}

/** Asks for a new password for someone else. */
function ResetPasswordModal({ person, onClose, onDone }) {
  const { t } = useI18n()
  const errorText = useErrorText()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  const formId = useId()

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    const problem = passwordProblem(password)
    setError(problem)
    if (problem) {
      ref.current?.focus()
      return
    }
    setBusy(true)
    setFormError('')
    try {
      await api(`/admin/users/${person.id}/password`, { method: 'POST', body: { password } })
      onDone()
      onClose()
    } catch (failure) {
      setBusy(false)
      setFormError(errorText(failure))
    }
  }

  return (
    <Modal
      title={t('admin.reset.title', { name: person.displayName })}
      description={t('admin.reset.message')}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" form={formId} className="btn-primary" disabled={busy} aria-busy={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {t('admin.reset.submit')}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
            {formError}
          </p>
        )}
        <TextField
          label={t('admin.reset.password')}
          inputRef={ref}
          data-autofocus
          password
          value={password}
          error={error && t(error)}
          hint={t('auth.password.hint')}
          autoComplete="new-password"
          maxLength={LIMITS.passwordMax + 20}
          onChange={(e) => setPassword(e.target.value)}
        />
      </form>
    </Modal>
  )
}

/** One numbered page of the admin user list. Filters or page size changing go back to page 1. */
function useUserPage(buildPath, pageSize, resetKey) {
  const [page, setPage] = useState(1)
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const pathRef = useRef(buildPath)
  pathRef.current = buildPath
  const run = useRef(null)

  useEffect(() => setPage(1), [resetKey, pageSize])

  const load = useCallback(async () => {
    run.current?.abort()
    const mine = new AbortController()
    run.current = mine
    setLoading(true)
    setError(null)
    try {
      const data = await api(pathRef.current((page - 1) * pageSize, pageSize), { signal: mine.signal })
      const pages = Math.max(1, Math.ceil((Number(data.total) || 0) / pageSize))
      if (page > pages) {
        setPage(pages)
        return
      }
      setItems(data.users || [])
      setTotal(Number(data.total) || 0)
      setLoading(false)
    } catch (failure) {
      if (isAbort(failure)) return
      setError(failure)
      setLoading(false)
    }
  }, [page, pageSize, resetKey])

  useEffect(() => {
    load()
    return () => run.current?.abort()
  }, [load])

  return {
    items,
    total,
    loading,
    error,
    page,
    setPage,
    reload: load,
    patchItem: (id, patch) => setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item))),
    // A deleted row leaves a gap in the page: load it again so the page stays full.
    removeItem: () => load(),
  }
}

export default function AdminUsers() {
  const { user: me } = useAuth()
  const { lang, t, num } = useI18n()
  const { toast } = useToast()
  const { openConfirm } = useUI()
  const errorText = useErrorText()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [role, setRole] = useState('')
  const [sort, setSort] = useState('newest')
  const [resetting, setResetting] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const q = useDebounced(query.trim(), 300)
  const [pageSize, setPageSize] = useState(10)
  const list = useUserPage(
    (offset, limit) =>
      `/admin/users?q=${encodeURIComponent(q)}&status=${status}&role=${role}&sort=${sort}&limit=${limit}&offset=${offset}`,
    pageSize,
    `${q}|${status}|${role}|${sort}`,
  )

  const fail = (error) => toast(errorText(error), { key: 'admin-action', tone: 'info' })

  const change = async (person, patch, doneMessage) => {
    setBusyId(person.id)
    try {
      const data = await api(`/admin/users/${person.id}`, { method: 'PATCH', body: patch })
      list.patchItem(person.id, data.user)
      toast(doneMessage, { key: 'admin-action' })
    } catch (error) {
      fail(error)
    }
    setBusyId(null)
  }

  const toggleBlock = (person) => {
    const blocking = person.status !== 'blocked'
    const run = () =>
      change(
        person,
        { status: blocking ? 'blocked' : 'active' },
        msg(blocking ? 'admin.done.blocked' : 'admin.done.unblocked', { name: person.displayName }),
      )
    if (!blocking) return run()
    return openConfirm({
      title: msg('admin.block.title', { name: person.displayName }),
      message: msg('admin.block.message'),
      confirmLabel: msg('admin.block'),
      onConfirm: run,
    })
  }

  const toggleRole = (person) => {
    const promoting = person.role !== 'admin'
    change(
      person,
      { role: promoting ? 'admin' : 'user' },
      msg(promoting ? 'admin.done.promoted' : 'admin.done.demoted', { name: person.displayName }),
    )
  }

  const remove = (person) =>
    openConfirm({
      title: msg('admin.delete.title', { name: person.displayName }),
      message: msg('admin.delete.message'),
      confirmLabel: msg('common.delete'),
      onConfirm: async () => {
        setBusyId(person.id)
        try {
          await api(`/admin/users/${person.id}`, { method: 'DELETE' })
          list.removeItem(person.id)
          toast(msg('admin.done.deleted', { name: person.displayName }), { key: 'admin-action' })
        } catch (error) {
          fail(error)
        }
        setBusyId(null)
      },
    })

  const actions = (person) => {
    const self = person.id === me.id
    const busy = busyId === person.id
    const btn = 'btn-outline !min-h-0 !px-3 !py-1.5 text-xs'
    return (
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btn} disabled={busy || self} onClick={() => toggleBlock(person)}>
          {person.status === 'blocked' ? <RotateCcw size={13} aria-hidden="true" /> : <Ban size={13} aria-hidden="true" />}
          {t(person.status === 'blocked' ? 'admin.unblock' : 'admin.block')}
          <span className="sr-only"> {person.displayName}</span>
        </button>
        <button type="button" className={btn} disabled={busy || self} onClick={() => toggleRole(person)}>
          {person.role === 'admin' ? <ShieldOff size={13} aria-hidden="true" /> : <ShieldCheck size={13} aria-hidden="true" />}
          {t(person.role === 'admin' ? 'admin.removeAdmin' : 'admin.makeAdmin')}
          <span className="sr-only"> {person.displayName}</span>
        </button>
        <button type="button" className={btn} disabled={busy} onClick={() => setResetting(person)}>
          <KeyRound size={13} aria-hidden="true" />
          {t('admin.resetPassword')}
          <span className="sr-only"> {person.displayName}</span>
        </button>
        <button type="button" className={cx(btn, '!text-danger')} disabled={busy || self} onClick={() => remove(person)}>
          <Trash2 size={13} aria-hidden="true" />
          {t('common.delete')}
          <span className="sr-only"> {person.displayName}</span>
        </button>
      </div>
    )
  }

  const identity = (person) => (
    <div className="flex min-w-0 items-center gap-3">
      <UserAvatar user={person} showOnline={false} />
      <div className="min-w-0">
        {/* Plain text: an administrator has no access to the public profile pages. */}
        <span className="block truncate text-sm font-bold">{person.displayName}</span>
        <p className="truncate text-xs text-muted">@{person.username}</p>
      </div>
    </div>
  )

  const badges = (person) => (
    <div className="flex flex-wrap gap-1.5">
      <Badge tone={person.role === 'admin' ? 'accent' : 'plain'}>{t(person.role === 'admin' ? 'admin.role.admin' : 'admin.role.user')}</Badge>
      <Badge tone={person.status === 'blocked' ? 'danger' : 'ok'}>{t(person.status === 'blocked' ? 'admin.status.blocked' : 'admin.status.active')}</Badge>
    </div>
  )

  const seen = (person) => (person.lastSeenAt ? formatDateTime(lang, person.lastSeenAt) : t('admin.never'))
  const select = 'field !w-auto !rounded-full !py-2 pr-8 text-sm'
  const filterId = useId()

  return (
    <div className="space-y-4">
      <form role="search" className="flex flex-wrap items-center gap-2" onSubmit={(e) => e.preventDefault()}>
        <div className="relative min-w-[12rem] flex-1">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            className="field !rounded-full !pl-10"
            value={query}
            maxLength={60}
            placeholder={t('admin.users.search')}
            aria-label={t('admin.users.search')}
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <label className="sr-only" htmlFor={`${filterId}-status`}>{t('admin.filter.status')}</label>
        <select id={`${filterId}-status`} className={select} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('admin.filter.anyStatus')}</option>
          <option value="active">{t('admin.status.active')}</option>
          <option value="blocked">{t('admin.status.blocked')}</option>
        </select>
        <label className="sr-only" htmlFor={`${filterId}-role`}>{t('admin.filter.role')}</label>
        <select id={`${filterId}-role`} className={select} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">{t('admin.filter.anyRole')}</option>
          <option value="user">{t('admin.role.user')}</option>
          <option value="admin">{t('admin.role.admin')}</option>
        </select>
        <label className="sr-only" htmlFor={`${filterId}-sort`}>{t('admin.filter.sort')}</label>
        <select id={`${filterId}-sort`} className={select} value={sort} onChange={(e) => setSort(e.target.value)}>
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`admin.sort.${s}`)}
            </option>
          ))}
        </select>
      </form>
      <p role="status" className="min-h-[1.25rem] text-sm text-muted">
        {!list.loading && !list.error && t('people.found', { count: list.total })}
      </p>

      {list.loading && !list.items.length ? (
        <div aria-busy="true" aria-label={t('common.loading')} className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-16 rounded-2xl" />
          ))}
        </div>
      ) : list.error && !list.items.length ? (
        <ErrorPanel error={list.error} onRetry={list.reload} />
      ) : !list.items.length ? (
        <EmptyState icon={Users} title={t('admin.users.emptyTitle')} message={t('admin.users.emptyMessage')} />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-3xl border border-line bg-surface lg:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t('admin.tab.users')}</caption>
              <thead className="bg-cream text-xs text-muted">
                <tr>
                  {['admin.col.user', 'admin.col.state', 'admin.col.joined', 'admin.col.seen', 'admin.col.numbers', 'admin.col.actions'].map((key) => (
                    <th key={key} scope="col" className="px-3 py-2.5 font-bold">
                      {t(key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.items.map((person) => (
                  <tr key={person.id} className="align-top">
                    <td className="max-w-[14rem] px-3 py-3">{identity(person)}</td>
                    <td className="px-3 py-3">{badges(person)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs">{formatDate(lang, person.createdAt)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs">{seen(person)}</td>
                    <td className="px-3 py-3 text-xs">
                      {t('admin.numbers', { followers: num(person.followers), following: num(person.following), messages: num(person.messagesSent) })}
                    </td>
                    <td className="min-w-[15rem] px-3 py-3">{actions(person)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 lg:hidden">
            {list.items.map((person) => (
              <li key={person.id} className="min-w-0 space-y-3 rounded-3xl border border-line bg-surface p-4">
                {identity(person)}
                {badges(person)}
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-muted">{t('admin.col.joined')}</dt>
                  <dd>{formatDate(lang, person.createdAt)}</dd>
                  <dt className="text-muted">{t('admin.col.seen')}</dt>
                  <dd>{seen(person)}</dd>
                  <dt className="text-muted">{t('admin.col.numbers')}</dt>
                  <dd>{t('admin.numbers', { followers: num(person.followers), following: num(person.following), messages: num(person.messagesSent) })}</dd>
                </dl>
                {actions(person)}
              </li>
            ))}
          </ul>
          {list.error && <ErrorPanel error={list.error} onRetry={list.reload} />}
          <Paginator page={list.page} pageSize={pageSize} total={list.total} sizes={PAGE_SIZES} onPage={list.setPage} onSize={setPageSize} />
        </>
      )}
      {resetting && (
        <ResetPasswordModal
          person={resetting}
          onClose={() => setResetting(null)}
          onDone={() => toast(msg('admin.done.reset', { name: resetting.displayName }), { key: 'admin-action' })}
        />
      )}
    </div>
  )
}
