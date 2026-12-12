import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loader2, ShieldCheck } from 'lucide-react'
import TextField from '../components/ui/TextField.jsx'
import { useErrorText } from '../hooks/useErrorText.js'
import AdminStats from '../components/admin/AdminStats.jsx'
import AdminUsers from '../components/admin/AdminUsers.jsx'
import AdminLog from '../components/admin/AdminLog.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useI18n } from '../i18n/I18nContext.jsx'
import { cx } from '../lib/format.js'

const TABS = [
  { id: 'stats', labelKey: 'admin.tab.stats', Panel: AdminStats },
  { id: 'users', labelKey: 'admin.tab.users', Panel: AdminUsers },
  { id: 'log', labelKey: 'admin.tab.log', Panel: AdminLog },
]

/** Sign-in right on the admin page: the admin types the login and password here. */
function AdminLogin({ title, message }) {
  const { login } = useAuth()
  const { t } = useI18n()
  const errorText = useErrorText()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await login(username.trim().toLowerCase(), password)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <div className="page-wrap flex justify-center pt-10 sm:pt-16">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-3xl border border-line bg-surface p-6 shadow-lift">
        <div className="flex items-center gap-3">
          <ShieldCheck size={28} aria-hidden="true" />
          <h1 className="text-3xl">{title}</h1>
        </div>
        <p className="text-sm text-muted">{message}</p>
        {error && <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">{error}</p>}
        <TextField
          label={t('auth.username')}
          value={username}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => setUsername(e.target.value)}
        />
        <TextField
          label={t('auth.password')}
          password
          value={password}
          autoComplete="current-password"
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" className="btn-primary w-full" disabled={busy || !username || !password} aria-busy={busy}>
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {t('auth.login')}
        </button>
      </form>
    </div>
  )
}

export default function Admin() {
  const { user, loading, isAdmin } = useAuth()
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  useDocumentTitle(t('admin.title'))

  if (loading) {
    return <div className="page-wrap pt-6 sm:pt-8"><div className="skeleton h-40 rounded-3xl" aria-busy="true" aria-label={t('common.loading')} /></div>
  }
  if (!user) return <AdminLogin title={t('admin.guestTitle')} message={t('admin.guestMessage')} />
  // Signed in as an ordinary account: the form lets the admin switch to the admin account.
  if (!isAdmin) return <AdminLogin title={t('admin.noAccessTitle')} message={t('admin.noAccessMessage')} />

  const tab = TABS.find((item) => item.id === params.get('tab')) ?? TABS[0]
  const select = (id) => setParams({ tab: id }, { replace: true })
  const onKey = (event) => {
    const index = TABS.indexOf(tab)
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }
    if (!(event.key in moves)) return
    event.preventDefault()
    const next = TABS[(moves[event.key] + TABS.length) % TABS.length]
    select(next.id)
    document.getElementById(`admin-tab-${next.id}`)?.focus()
  }
  const { Panel } = tab

  return (
    <div className="page-wrap pt-6 sm:pt-8">
      <h1 className="text-4xl sm:text-5xl">{t('admin.title')}</h1>
      <div role="tablist" aria-label={t('admin.title')} onKeyDown={onKey} className="no-scrollbar mb-6 mt-5 flex overflow-x-auto border-b border-line">
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`admin-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab.id === item.id}
            aria-controls="admin-panel"
            tabIndex={tab.id === item.id ? 0 : -1}
            onClick={() => select(item.id)}
            className={cx(
              '-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 pb-3 pt-2 text-sm font-bold transition',
              tab.id === item.id ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>
      <div id="admin-panel" role="tabpanel" aria-labelledby={`admin-tab-${tab.id}`}>
        <Panel />
      </div>
    </div>
  )
}
