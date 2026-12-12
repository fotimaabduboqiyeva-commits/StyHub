import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { CalendarDays, MessageCircle, UserRound } from 'lucide-react'
import UserAvatar from '../components/people/UserAvatar.jsx'
import FollowUserButton from '../components/people/FollowUserButton.jsx'
import UserListModal from '../components/people/UserListModal.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import ErrorPanel from '../components/ui/ErrorPanel.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useUI } from '../context/UIContext.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useI18n } from '../i18n/I18nContext.jsx'
import { api, isAbort } from '../lib/api.js'
import { formatDate } from '../lib/datetime.js'

function PublicProfileSkeleton() {
  return (
    <div className="page-wrap pt-6 sm:pt-8" aria-busy="true">
      <div className="flex flex-col items-center gap-3">
        <div className="skeleton h-28 w-28 rounded-full sm:h-32 sm:w-32" />
        <div className="skeleton h-10 w-56 rounded-xl" />
        <div className="skeleton h-4 w-32 rounded-xl" />
        <div className="skeleton mt-4 h-20 w-full max-w-md rounded-2xl" />
      </div>
    </div>
  )
}

export default function PublicProfile() {
  const { username } = useParams()
  const { user: me, loading: authLoading } = useAuth()
  const { openAuth } = useUI()
  const { lang, t, num } = useI18n()
  const [person, setPerson] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [list, setList] = useState(null)
  useDocumentTitle(person?.displayName ?? `@${username}`)

  const load = useCallback(
    (signal) => {
      setStatus('loading')
      setPerson(null)
      setList(null)
      api(`/users/by-username/${encodeURIComponent(username)}`, { signal })
        .then((data) => {
          setPerson(data.user)
          setStatus('ready')
        })
        .catch((failure) => {
          if (isAbort(failure)) return
          setError(failure)
          setStatus(failure.status === 404 ? 'missing' : failure.status === 401 ? 'guest' : 'error')
        })
    },
    [username],
  )

  useEffect(() => {
    if (authLoading || !me) return undefined
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [authLoading, me, load])

  if (authLoading) return <PublicProfileSkeleton />
  if (!me) {
    return (
      <div className="page-wrap pt-6 sm:pt-8">
        <EmptyState icon={UserRound} headingLevel={1} title={t('people.guestTitle')} message={t('people.guestMessage')}>
          <button type="button" className="btn-primary" onClick={() => openAuth('login')}>
            {t('auth.login')}
          </button>
          <button type="button" className="btn-outline" onClick={() => openAuth('register')}>
            {t('auth.register')}
          </button>
        </EmptyState>
      </div>
    )
  }
  if (username.toLowerCase() === me.username) return <Navigate to="/profile" replace />
  if (status === 'loading') return <PublicProfileSkeleton />
  if (status === 'missing') {
    return (
      <div className="page-wrap pt-6 sm:pt-8">
        <EmptyState icon={UserRound} headingLevel={1} title={t('people.missingTitle')} message={t('people.missingMessage')}>
          <Link to="/people" className="btn-primary">
            {t('people.title')}
          </Link>
        </EmptyState>
      </div>
    )
  }
  if (status !== 'ready') {
    return (
      <div className="page-wrap pt-6 sm:pt-8">
        <ErrorPanel error={error} onRetry={() => load()} />
      </div>
    )
  }

  const patch = (changes) => setPerson((p) => ({ ...p, ...changes }))

  return (
    <div className="page-wrap pt-6 sm:pt-8">
      <header className="flex flex-col items-center text-center">
        <UserAvatar user={person} size="xl" />
        <h1 className="mt-4 max-w-full break-words text-5xl">{person.displayName}</h1>
        <p className="mt-1 text-sm text-muted">@{person.username}</p>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={person.online ? 'h-2 w-2 rounded-full bg-emerald-500' : 'h-2 w-2 rounded-full bg-sand'}
            />
            {t(person.online ? 'people.online' : 'people.offline')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays size={13} aria-hidden="true" />
            {t('people.joined', { date: formatDate(lang, person.createdAt) })}
          </span>
        </p>
        {person.bio && <p className="mt-3 max-w-lg break-words leading-relaxed">{person.bio}</p>}
        {person.followsYou && <p className="mt-2 rounded-full bg-cream px-3 py-1 text-xs font-semibold">{t('people.followsYou')}</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <FollowUserButton user={person} onChange={patch} />
          <Link to={`/messages/${person.username}`} className="btn-outline">
            <MessageCircle size={15} aria-hidden="true" />
            {t('people.message')}
          </Link>
        </div>
        <ul className="mt-7 grid w-full max-w-sm grid-cols-2 gap-2" aria-label={t('profile.statistics')}>
          {[
            ['followers', person.followers, 'profile.tab.followers'],
            ['following', person.following, 'profile.tab.following'],
          ].map(([kind, count, labelKey]) => (
            <li key={kind}>
              <button
                type="button"
                className="w-full rounded-2xl bg-cream px-1 py-3 transition hover:bg-beige"
                onClick={() => setList(kind)}
              >
                <span className="block font-serif text-3xl font-semibold leading-none">{num(count)}</span>
                <span className="mt-1 block truncate text-xs font-semibold text-muted">{t(labelKey)}</span>
              </button>
            </li>
          ))}
        </ul>
      </header>
      {list && <UserListModal person={person} kind={list} onClose={() => setList(null)} />}
    </div>
  )
}
