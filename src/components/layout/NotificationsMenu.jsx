import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, MessageCircle } from 'lucide-react'
import UserAvatar from '../people/UserAvatar.jsx'
import FollowUserButton from '../people/FollowUserButton.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useRealtime } from '../../context/RealtimeContext.jsx'
import { usePopover } from '../../hooks/usePopover.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { cx } from '../../lib/format.js'

/** The bell: unread messages and the newest followers. Shown to logged-in users only. */
export default function NotificationsMenu() {
  const { user } = useAuth()
  const { unreadMessages, recentFollowers, unseenFollowers, markFollowersSeen } = useRealtime()
  const { open, toggle, close, containerRef, triggerRef } = usePopover()
  const { t, num } = useI18n()
  const [patches, setPatches] = useState({})
  if (!user) return null

  const unseenIds = new Set(unseenFollowers.map((u) => u.id))
  const badge = unreadMessages + unseenFollowers.length
  const empty = unreadMessages === 0 && recentFollowers.length === 0

  const onToggle = () => {
    // Opening the menu counts as seeing the followers it lists.
    if (!open) markFollowersSeen()
    toggle()
  }

  return (
    <div ref={containerRef} className="sm:relative">
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn relative"
        aria-expanded={open}
        aria-label={badge ? t('notifications.unreadLabel', { count: badge }) : t('notifications.title')}
        onClick={onToggle}
      >
        <Bell size={20} aria-hidden="true" />
        {badge > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-page ring-2 ring-page"
          >
            {badge > 99 ? '99+' : num(badge)}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute inset-x-3 top-full z-50 mt-1 max-h-[min(30rem,75vh)] animate-pop overflow-y-auto rounded-3xl border border-line bg-surface p-2 shadow-lift sm:inset-x-auto sm:right-0 sm:mt-2 sm:w-[23rem]">
          <h2 className="px-3 py-2 text-2xl">{t('notifications.title')}</h2>
          {empty && <p className="mx-3 mb-3 rounded-2xl bg-cream px-4 py-5 text-center text-sm text-muted">{t('notifications.empty')}</p>}
          {unreadMessages > 0 && (
            <Link to="/messages" className="menu-item bg-cream" onClick={() => close()}>
              <MessageCircle size={18} aria-hidden="true" />
              <span className="flex-1 font-semibold">{t('notifications.unreadMessages', { count: unreadMessages })}</span>
            </Link>
          )}
          {recentFollowers.length > 0 && (
            <>
              <h3 className="px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-muted">
                {t('notifications.newFollowers')}
              </h3>
              <ul>
                {recentFollowers.map((listed) => {
                  const person = { ...listed, ...patches[listed.id] }
                  return (
                  <li key={person.id} className={cx('flex items-center gap-2 rounded-xl px-3 py-2', unseenIds.has(person.id) && 'bg-cream')}>
                    <UserAvatar user={person} />
                    <Link to={`/u/${person.username}`} className="min-w-0 flex-1" onClick={() => close()}>
                      <span className="block truncate text-sm font-bold">{person.displayName}</span>
                      <span className="block truncate text-xs text-muted">{t('notifications.startedFollowing')}</span>
                    </Link>
                    <FollowUserButton user={person} className="!min-h-[2.25rem] !px-3 text-xs" onChange={(patch) => setPatches((p) => ({ ...p, [person.id]: patch }))} />
                  </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
