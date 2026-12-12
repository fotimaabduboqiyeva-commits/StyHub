import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowLeft, Ban, Check, CheckCheck, Loader2, Send, Trash2 } from 'lucide-react'
import UserAvatar from '../people/UserAvatar.jsx'
import ErrorPanel from '../ui/ErrorPanel.jsx'
import { useRealtime } from '../../context/RealtimeContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useUI } from '../../context/UIContext.jsx'
import { useErrorText } from '../../hooks/useErrorText.js'
import { useVisibleInterval } from '../../hooks/useVisibleInterval.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'
import { api } from '../../lib/api.js'
import { dayKey, daysAgo, formatClock, formatDate } from '../../lib/datetime.js'
import { cx } from '../../lib/format.js'
import { LIMITS } from '../../lib/validation.js'

const PAGE = 30
const NEAR_BOTTOM = 80

/** Adds or replaces a message, keeping the list in ascending order of id. */
function upsert(list, message) {
  const index = list.findIndex((m) => m.id === message.id)
  if (index >= 0) {
    const next = [...list]
    next[index] = { ...next[index], ...message }
    return next
  }
  return [...list, message].sort((a, b) => a.id - b.id)
}

/** One conversation: history, live updates, delete and the composer. Text is always rendered as text. */
export default function ChatThread({ peer, onRead, onSent }) {
  const { lang, t } = useI18n()
  const { connected, subscribe, refreshCounters, POLL_MS } = useRealtime()
  const { toast } = useToast()
  const { openConfirm } = useUI()
  const errorText = useErrorText()
  const [messages, setMessages] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [fresh, setFresh] = useState(0)
  const [announce, setAnnounce] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const listRef = useRef(null)
  const stick = useRef(true)
  const intent = useRef(null)
  const restore = useRef(null)
  const knownIds = useRef(new Set())

  const markRead = useCallback(() => {
    api(`/chats/${peer.id}/read`, { method: 'POST' })
      .then(() => {
        refreshCounters()
        onRead?.(peer.id)
      })
      .catch(() => {})
  }, [peer.id, refreshCounters, onRead])

  // A new person: start over.
  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    setMessages([])
    setFresh(0)
    setText('')
    setSendError('')
    stick.current = true
    api(`/chats/${peer.id}/messages?limit=${PAGE}`, { signal: controller.signal })
      .then((data) => {
        knownIds.current = new Set(data.messages.map((m) => m.id))
        intent.current = 'bottom'
        setMessages(data.messages)
        setHasMore(Boolean(data.hasMore))
        setStatus('ready')
        refreshCounters()
        onRead?.(peer.id)
      })
      .catch((failure) => {
        if (failure.name === 'AbortError') return
        setError(failure)
        setStatus('error')
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peer.id])

  const retry = () => {
    setStatus('loading')
    setError(null)
    loadAgain()
  }
  function loadAgain() {
    api(`/chats/${peer.id}/messages?limit=${PAGE}`)
      .then((data) => {
        knownIds.current = new Set(data.messages.map((m) => m.id))
        intent.current = 'bottom'
        setMessages(data.messages)
        setHasMore(Boolean(data.hasMore))
        setStatus('ready')
        refreshCounters()
      })
      .catch((failure) => {
        setError(failure)
        setStatus('error')
      })
  }

  /** An incoming message is handled the same way whether it came by socket or by polling. */
  const receive = useCallback(
    (message) => {
      const isNew = !knownIds.current.has(message.id)
      knownIds.current.add(message.id)
      setMessages((list) => upsert(list, message))
      if (!isNew || message.fromMe) return
      setAnnounce(t('chat.newFrom', { name: peer.displayName }))
      if (stick.current) intent.current = 'bottom'
      else setFresh((n) => n + 1)
      if (document.visibilityState === 'visible') markRead()
    },
    [t, peer.displayName, markRead],
  )

  useEffect(
    () =>
      subscribe((frame) => {
        if (frame.chatUserId !== peer.id) return
        if (frame.type === 'message') receive(frame.message)
        else if (frame.type === 'message_deleted') {
          setMessages((list) => list.map((m) => (m.id === frame.id ? { ...m, deleted: true, text: '' } : m)))
        } else if (frame.type === 'read') {
          const now = new Date().toISOString()
          setMessages((list) => list.map((m) => (m.fromMe && !m.readAt ? { ...m, readAt: now } : m)))
        }
      }),
    [subscribe, peer.id, receive],
  )

  // Without the socket the open conversation is polled (paused while the tab is hidden).
  useVisibleInterval(
    () => {
      api(`/chats/${peer.id}/messages?limit=50`)
        .then((data) => data.messages.forEach(receive))
        .catch(() => {})
    },
    connected || status !== 'ready' ? null : POLL_MS,
  )

  // Come back to the tab: what arrived meanwhile counts as read now.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && status === 'ready' && markRead()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [status, markRead])

  useLayoutEffect(() => {
    const node = listRef.current
    if (!node) return
    if (restore.current) {
      node.scrollTop = node.scrollHeight - restore.current.height + restore.current.top
      restore.current = null
    } else if (intent.current === 'bottom') {
      node.scrollTop = node.scrollHeight
    }
    intent.current = null
  }, [messages, status])

  const onScroll = () => {
    const node = listRef.current
    stick.current = node.scrollHeight - node.scrollTop - node.clientHeight < NEAR_BOTTOM
    if (stick.current) setFresh(0)
  }

  const scrollToBottom = () => {
    const node = listRef.current
    node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' })
    setFresh(0)
  }

  const loadEarlier = async () => {
    if (loadingMore || !messages.length) return
    setLoadingMore(true)
    try {
      const data = await api(`/chats/${peer.id}/messages?before=${messages[0].id}&limit=${PAGE}`)
      const node = listRef.current
      restore.current = { height: node.scrollHeight, top: node.scrollTop }
      data.messages.forEach((m) => knownIds.current.add(m.id))
      setMessages((list) => data.messages.reduce(upsert, list))
      setHasMore(Boolean(data.hasMore))
    } catch (failure) {
      toast(errorText(failure), { key: 'chat-earlier', tone: 'info' })
    }
    setLoadingMore(false)
  }

  const send = async () => {
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    setSendError('')
    try {
      const data = await api(`/chats/${peer.id}/messages`, { method: 'POST', body: { text: body } })
      knownIds.current.add(data.message.id)
      stick.current = true
      intent.current = 'bottom'
      setMessages((list) => upsert(list, data.message))
      setText('')
      onSent?.(peer, data.message)
    } catch (failure) {
      // The text stays in the box so nothing is lost.
      setSendError(failure.status === 429 ? t('chat.rateLimited') : errorText(failure))
    }
    setSending(false)
  }

  const confirmDelete = (message) =>
    openConfirm({
      title: msg('chat.deleteTitle'),
      message: msg('chat.deleteMessage'),
      confirmLabel: msg('common.delete'),
      onConfirm: async () => {
        try {
          await api(`/messages/${message.id}`, { method: 'DELETE' })
          setMessages((list) => list.map((m) => (m.id === message.id ? { ...m, deleted: true, text: '' } : m)))
        } catch (failure) {
          toast(errorText(failure), { key: 'chat-delete', tone: 'info' })
        }
      },
    })

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }

  const label = (iso) => {
    const diff = daysAgo(iso)
    if (diff === 0) return t('chat.today')
    if (diff === 1) return t('chat.yesterday')
    return formatDate(lang, iso)
  }

  let previousDay = ''
  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={t('chat.conversationWith', { name: peer.displayName })}>
      <header className="flex items-center gap-3 border-b border-line px-3 py-3 sm:px-4">
        <Link to="/messages" className="icon-btn md:hidden" aria-label={t('chat.back')}>
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <UserAvatar user={peer} />
        <div className="min-w-0 flex-1">
          <Link to={`/u/${peer.username}`} className="block truncate text-sm font-bold hover:underline">
            {peer.displayName}
          </Link>
          <p className="truncate text-xs text-muted">{t(peer.online ? 'people.online' : 'people.offline')} · @{peer.username}</p>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={listRef} onScroll={onScroll} className="slim-scrollbar h-full overflow-y-auto overscroll-contain px-3 py-4 sm:px-5">
          {status === 'loading' && (
            <div aria-busy="true" aria-label={t('common.loading')} className="space-y-3">
              <div className="skeleton h-10 w-2/3 rounded-2xl" />
              <div className="skeleton ml-auto h-10 w-1/2 rounded-2xl" />
              <div className="skeleton h-10 w-3/5 rounded-2xl" />
            </div>
          )}
          {status === 'error' && <ErrorPanel error={error} onRetry={retry} />}
          {status === 'ready' && (
            <>
              {hasMore && (
                <div className="mb-3 flex justify-center">
                  <button type="button" className="btn-outline !min-h-0 !py-1.5 text-xs" disabled={loadingMore} onClick={loadEarlier}>
                    {loadingMore && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
                    {t('chat.loadEarlier')}
                  </button>
                </div>
              )}
              {messages.length === 0 && (
                <p className="mx-auto my-10 max-w-xs text-center text-sm text-muted">{t('chat.startMessage', { name: peer.displayName })}</p>
              )}
              <ul className="space-y-1.5">
                {messages.map((m) => {
                  const day = dayKey(m.createdAt)
                  const separator = day !== previousDay
                  previousDay = day
                  return (
                    <li key={m.id}>
                      {separator && (
                        <p className="my-3 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">{label(m.createdAt)}</p>
                      )}
                      <div className={cx('group flex items-end gap-1', m.fromMe ? 'justify-end' : 'justify-start')}>
                        {m.fromMe && !m.deleted && (
                          <button
                            type="button"
                            className="icon-btn !h-8 !w-8 text-muted opacity-100 hover:!text-danger focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                            aria-label={t('chat.delete')}
                            onClick={() => confirmDelete(m)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        )}
                        <div
                          className={cx(
                            'max-w-[82%] rounded-2xl px-3.5 py-2 text-sm sm:max-w-[70%]',
                            m.deleted
                              ? 'border border-dashed border-line text-muted'
                              : m.fromMe
                                ? 'rounded-br-md bg-ink text-page'
                                : 'rounded-bl-md bg-cream text-ink',
                          )}
                        >
                          {m.deleted ? (
                            <p className="flex items-center gap-1.5 italic">
                              <Ban size={13} aria-hidden="true" />
                              {t('chat.deleted')}
                            </p>
                          ) : (
                            <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.text}</p>
                          )}
                          <p className={cx('mt-0.5 flex items-center justify-end gap-1 text-[10px]', m.fromMe && !m.deleted ? 'text-page/70' : 'text-muted')}>
                            <time dateTime={m.createdAt}>{formatClock(lang, m.createdAt)}</time>
                            {m.fromMe && !m.deleted && (
                              <>
                                {m.readAt ? <CheckCheck size={13} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
                                <span className="sr-only">{t(m.readAt ? 'chat.read' : 'chat.sent')}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
        {fresh > 0 && (
          <button type="button" className="btn-primary absolute bottom-3 left-1/2 -translate-x-1/2 !min-h-0 !py-2 text-xs shadow-lift" onClick={scrollToBottom}>
            <ArrowDown size={14} aria-hidden="true" />
            {t('chat.newMessages', { count: fresh })}
          </button>
        )}
        <p role="status" aria-live="polite" className="sr-only">
          {announce}
        </p>
      </div>

      <form
        className="border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        {sendError && (
          <p role="alert" className="mb-2 text-sm font-medium text-danger">
            {sendError}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            className="field max-h-32 min-h-[2.75rem] flex-1 resize-none !rounded-2xl !py-2.5"
            rows={1}
            value={text}
            maxLength={LIMITS.message}
            disabled={sending}
            aria-label={t('chat.compose')}
            placeholder={t('chat.compose')}
            onChange={(e) => {
              setText(e.target.value)
              e.target.style.height = 'auto'
              e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`
            }}
            onKeyDown={onKeyDown}
          />
          <button type="submit" className="btn-primary !h-11 !w-11 shrink-0 !px-0" disabled={sending || !text.trim()} aria-busy={sending} aria-label={t('chat.send')}>
            {sending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
          </button>
        </div>
        <p className="mt-1 flex justify-between gap-2 text-[11px] text-muted">
          <span className="hidden sm:inline">{t('chat.composeHint')}</span>
          <span className={cx('ml-auto', text.length > LIMITS.message - 100 && 'font-bold text-danger')}>
            {text.length}/{LIMITS.message}
          </span>
        </p>
      </form>
    </section>
  )
}
