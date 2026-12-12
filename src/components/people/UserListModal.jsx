import { Link } from 'react-router-dom'
import { Loader2, Users } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import ErrorPanel from '../ui/ErrorPanel.jsx'
import UserAvatar from './UserAvatar.jsx'
import FollowUserButton from './FollowUserButton.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { usePagedList } from '../../hooks/usePagedList.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** The followers or the following of a person, as a list in a dialog. `kind` is 'followers' or 'following'. */
export default function UserListModal({ person, kind, onClose }) {
  const { user: me } = useAuth()
  const { t } = useI18n()
  const list = usePagedList((offset, limit) => `/users/${person.id}/${kind}?limit=${limit}&offset=${offset}`)
  const { items, loading, loadingMore, error, hasMore, loadMore, reload, patchItem } = list

  return (
    <Modal
      title={t(kind === 'followers' ? 'people.followersOf' : 'people.followingOf', { name: person.displayName })}
      onClose={onClose}
    >
      {loading ? (
        <ul aria-busy="true" aria-label={t('common.loading')} className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="skeleton h-16 rounded-2xl" />
          ))}
        </ul>
      ) : error && !items.length ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : !items.length ? (
        <p className="flex items-center gap-2 rounded-2xl bg-cream px-4 py-4 text-sm text-muted">
          <Users size={16} aria-hidden="true" />
          {t(kind === 'followers' ? 'people.noFollowers' : 'people.noFollowing')}
        </p>
      ) : (
        <>
          <ul className="space-y-1">
            {items.map((user) => (
              <li key={user.id} className="flex items-center gap-3 rounded-2xl px-1 py-2">
                <UserAvatar user={user} />
                <div className="min-w-0 flex-1">
                  <Link to={`/u/${user.username}`} className="block truncate text-sm font-bold hover:underline">
                    {user.displayName}
                  </Link>
                  <p className="truncate text-xs text-muted">@{user.username}</p>
                </div>
                {me?.id !== user.id && (
                  <FollowUserButton user={user} className="!min-h-[2.25rem]" onChange={(patch) => patchItem(user.id, patch)} />
                )}
              </li>
            ))}
          </ul>
          {error && <ErrorPanel error={error} onRetry={loadMore} className="mt-3" />}
          {hasMore && !error && (
            <div className="mt-4 flex justify-center">
              <button type="button" className="btn-outline" disabled={loadingMore} onClick={loadMore}>
                {loadingMore && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                {t('common.loadMore')}
              </button>
            </div>
          )}
        </>
      )}
    </Modal>
  )
}
