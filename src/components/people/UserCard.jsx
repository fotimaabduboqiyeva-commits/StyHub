import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import UserAvatar from './UserAvatar.jsx'
import FollowUserButton from './FollowUserButton.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** A person as a card: who they are, how many follow them, and what you can do about it. `children` add actions. */
export default function UserCard({ user, onChange, children }) {
  const { user: me } = useAuth()
  const { t } = useI18n()
  const isMe = me?.id === user.id

  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-soft sm:p-5">
      <div className="flex items-center gap-3">
        <UserAvatar user={user} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-2xl leading-tight">
            <Link to={`/u/${user.username}`} className="rounded hover:underline">
              {user.displayName}
            </Link>
          </h3>
          <p className="truncate text-xs text-muted">@{user.username}</p>
        </div>
      </div>
      {user.bio ? <p className="break-words text-sm text-muted">{user.bio}</p> : null}
      <p className="text-xs font-semibold">{t('people.followersCount', { count: user.followers })}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {isMe ? (
          <Link to="/profile" className="btn-outline">
            {t('people.thisIsYou')}
          </Link>
        ) : (
          <>
            <FollowUserButton user={user} onChange={onChange} />
            <Link to={`/messages/${user.username}`} className="btn-outline !px-4">
              <MessageCircle size={15} aria-hidden="true" />
              {t('people.message')}
            </Link>
          </>
        )}
        {children}
      </div>
    </li>
  )
}
