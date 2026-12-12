import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MessageCircle, UserRound } from 'lucide-react'
import ChatList from '../components/chat/ChatList.jsx'
import ChatThread from '../components/chat/ChatThread.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import ErrorPanel from '../components/ui/ErrorPanel.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useUI } from '../context/UIContext.jsx'
import { useChats } from '../hooks/useChats.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useI18n } from '../i18n/I18nContext.jsx'
import { api, isAbort } from '../lib/api.js'
import { cx } from '../lib/format.js'

/** Looks the person up by username; `state` is 'loading', 'ready', 'missing', 'self' or 'error'. */
function usePeer(username, me) {
  const [peer, setPeer] = useState(null)
  const [state, setState] = useState('loading')
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!username) return undefined
    if (username.toLowerCase() === me.username) {
      setState('self')
      return undefined
    }
    const controller = new AbortController()
    setState('loading')
    api(`/users/by-username/${encodeURIComponent(username)}`, { signal: controller.signal })
      .then((data) => {
        setPeer(data.user)
        setState('ready')
      })
      .catch((failure) => {
        if (isAbort(failure)) return
        setError(failure)
        setState(failure.status === 404 ? 'missing' : 'error')
      })
    return () => controller.abort()
  }, [username, me.username, attempt])

  return { peer, state, error, retry: () => setAttempt((n) => n + 1) }
}

function Placeholder({ icon: Icon, title, message, children }) {
  return (
    <div className="flex h-full items-center justify-center p-4">
      <EmptyState icon={Icon} title={title} message={message} className="w-full max-w-md">
        {children}
      </EmptyState>
    </div>
  )
}

function Pane({ username, me, chats }) {
  const { t } = useI18n()
  const { peer, state, error, retry } = usePeer(username, me)

  if (!username) {
    return <Placeholder icon={MessageCircle} title={t('chat.selectTitle')} message={t('chat.selectMessage')} />
  }
  if (state === 'self') {
    return (
      <Placeholder icon={UserRound} title={t('chat.selfTitle')} message={t('chat.selfMessage')}>
        <Link to="/people" className="btn-primary">
          {t('people.title')}
        </Link>
      </Placeholder>
    )
  }
  if (state === 'missing') {
    return (
      <Placeholder icon={UserRound} title={t('people.missingTitle')} message={t('chat.missingMessage')}>
        <Link to="/people" className="btn-primary">
          {t('people.title')}
        </Link>
      </Placeholder>
    )
  }
  if (state === 'error') return <div className="p-4"><ErrorPanel error={error} onRetry={retry} /></div>
  if (state === 'loading' || !peer) {
    return <div className="skeleton m-4 h-16 rounded-2xl" aria-busy="true" aria-label={t('common.loading')} />
  }
  return <ChatThread key={peer.id} peer={peer} onRead={chats.markRead} onSent={chats.bump} />
}

export default function Messages() {
  const { user, loading } = useAuth()
  const { openAuth } = useUI()
  const { t } = useI18n()
  useDocumentTitle(t('chat.title'))

  if (!user) {
    return (
      <div className="page-wrap pt-6 sm:pt-8">
        <EmptyState icon={MessageCircle} headingLevel={1} title={t('chat.guestTitle')} message={t('chat.guestMessage')}>
          {!loading && (
            <>
              <button type="button" className="btn-primary" onClick={() => openAuth('login')}>
                {t('auth.login')}
              </button>
              <button type="button" className="btn-outline" onClick={() => openAuth('register')}>
                {t('auth.register')}
              </button>
            </>
          )}
        </EmptyState>
      </div>
    )
  }
  return <MessagesView me={user} />
}

function MessagesView({ me }) {
  const { username } = useParams()
  const { t } = useI18n()
  const [openUserId, setOpenUserId] = useState(null)
  const chats = useChats(openUserId)
  const { markRead: markOne } = chats
  // The thread reports who it shows, so that person's unread count stays at 0.
  const onRead = useCallback(
    (id) => {
      setOpenUserId(id)
      markOne(id)
    },
    [markOne],
  )
  const api2 = { ...chats, markRead: onRead }

  return (
    <div className="page-wrap pt-4 sm:pt-6">
      <h1 className="sr-only">{t('chat.title')}</h1>
      <div className="grid h-[calc(100dvh-13.5rem)] min-h-[26rem] overflow-hidden rounded-3xl border border-line bg-surface shadow-soft md:h-[calc(100dvh-9rem)] md:grid-cols-[minmax(16rem,22rem)_1fr]">
        <nav aria-label={t('chat.list')} className={cx('slim-scrollbar min-h-0 overflow-y-auto border-line md:border-r', username && 'hidden md:block')}>
          <h2 className="px-5 pb-1 pt-4 text-2xl">{t('chat.title')}</h2>
          <ChatList {...chats} activeUsername={username?.toLowerCase()} />
        </nav>
        <div className={cx('min-h-0 min-w-0', !username && 'hidden md:block')}>
          <Pane username={username} me={me} chats={api2} />
        </div>
      </div>
    </div>
  )
}
