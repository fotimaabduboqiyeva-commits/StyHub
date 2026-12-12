import { Loader2 } from 'lucide-react'
import UserCard from './UserCard.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import ErrorPanel from '../ui/ErrorPanel.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'

export const GRID = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'

/**
 * A paged list (from `usePagedList`) of people as cards, with its loading, error and empty states.
 * `extra(user, list)` returns more buttons for a card.
 */
export default function UserGrid({ list, empty, extra, skeletons = 3 }) {
  const { t } = useI18n()
  const { items, loading, loadingMore, error, hasMore, loadMore, reload, patchItem } = list

  if (loading) {
    return (
      <ul className={GRID} aria-busy="true" aria-label={t('common.loading')}>
        {Array.from({ length: skeletons }, (_, i) => (
          <li key={i} className="skeleton h-52 rounded-3xl" />
        ))}
      </ul>
    )
  }
  if (error && !items.length) return <ErrorPanel error={error} onRetry={reload} />
  if (!items.length) return <EmptyState icon={empty.icon} title={empty.title} message={empty.message}>{empty.children}</EmptyState>

  return (
    <>
      <ul className={GRID}>
        {items.map((user) => (
          <UserCard key={user.id} user={user} onChange={(patch) => patchItem(user.id, patch)}>
            {extra?.(user, list)}
          </UserCard>
        ))}
      </ul>
      {error && <ErrorPanel error={error} onRetry={loadMore} className="mt-4" />}
      {hasMore && !error && (
        <div className="mt-6 flex justify-center">
          <button type="button" className="btn-outline" disabled={loadingMore} aria-busy={loadingMore} onClick={loadMore}>
            {loadingMore && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {t('common.loadMore')}
          </button>
        </div>
      )}
    </>
  )
}
