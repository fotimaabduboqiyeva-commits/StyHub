import { useMemo } from 'react'
import { Sparkles } from 'lucide-react'
import Masonry from './Masonry.jsx'
import { useInfiniteList } from '../../hooks/useInfiniteList.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** Masonry that grows as you scroll, with a "Load more" button as the explicit alternative. */
export default function InfiniteGallery({ items, resetKey, pageSize = 20, board }) {
  const { visible, hasMore, loadMore, sentinelRef } = useInfiniteList(items, { pageSize, resetKey })
  const listIds = useMemo(() => items.map((i) => i.id), [items])
  const { t } = useI18n()

  return (
    <div>
      <Masonry key={resetKey} items={visible} listIds={listIds} board={board} />
      {hasMore ? (
        <div ref={sentinelRef} className="flex flex-col items-center gap-3 py-10">
          <button type="button" className="btn-secondary" onClick={loadMore}>
            {t('common.loadMore')}
          </button>
          <p className="text-xs text-muted">
            {t('gallery.showing', { visible: visible.length, total: items.length })}
          </p>
        </div>
      ) : (
        items.length > pageSize && (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
            <Sparkles size={16} aria-hidden="true" />
            {t('gallery.seenAll', { count: items.length })}
          </p>
        )
      )}
    </div>
  )
}
