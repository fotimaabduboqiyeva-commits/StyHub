import { Link } from 'react-router-dom'
import { Ban, MessageCircle, Users } from 'lucide-react'
import UserAvatar from '../people/UserAvatar.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import ErrorPanel from '../ui/ErrorPanel.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { cx } from '../../lib/format.js'
import { toMillis } from '../../lib/datetime.js'

/** The left pane: every conversation with its last message and unread count. */
export default function ChatList({ chats, loading, error, reload, activeUsername }) {
  const { t, num, timeAgo } = useI18n()

  if (loading) {
    return (
      <ul aria-busy="true" aria-label={t('common.loading')} className="space-y-2 p-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="skeleton h-16 rounded-2xl" />
        ))}
      </ul>
    )
  }
  if (error) return <ErrorPanel error={error} onRetry={() => reload()} className="m-3" />
  if (!chats.length) {
    return (
      <div className="p-3">
        <EmptyState icon={MessageCircle} title={t('chat.emptyTitle')} message={t('chat.emptyMessage')} className="!px-4 !py-10">
          <Link to="/people" className="btn-primary">
            <Users size={15} aria-hidden="true" />
            {t('people.title')}
          </Link>
        </EmptyState>
      </div>
    )
  }

  return (
    <ul className="p-2">
      {chats.map(({ user, lastMessage, unread }) => {
        const active = user.username === activeUsername
        return (
          <li key={user.id}>
            <Link
              to={`/messages/${user.username}`}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-cream',
                active && 'bg-beige/70',
              )}
            >
              <UserAvatar user={user} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cx('truncate text-sm', unread ? 'font-extrabold' : 'font-bold')}>{user.displayName}</span>
                  {lastMessage && (
                    <span className="shrink-0 text-[11px] text-muted">{timeAgo(toMillis(lastMessage.createdAt))}</span>
                  )}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className={cx('truncate text-xs', unread ? 'font-semibold text-ink' : 'text-muted')}>
                    {lastMessage ? (
                      lastMessage.deleted ? (
                        <span className="inline-flex items-center gap-1 italic">
                          <Ban size={11} aria-hidden="true" />
                          {t('chat.deleted')}
                        </span>
                      ) : (
                        <>
                          {lastMessage.fromMe && <span>{t('chat.you')}: </span>}
                          {lastMessage.text}
                        </>
                      )
                    ) : (
                      t('chat.noMessages')
                    )}
                  </span>
                  {unread > 0 && (
                    <span className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-page">
                      <span aria-hidden="true">{unread > 99 ? '99+' : num(unread)}</span>
                      <span className="sr-only">{t('chat.unreadCount', { count: unread })}</span>
                    </span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
