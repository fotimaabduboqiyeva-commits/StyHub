import { useEffect, useState } from 'react'
import { SearchX, WifiOff } from 'lucide-react'
import Masonry from '../gallery/Masonry.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import { searchWeb } from '../../lib/webSearch.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** Internet results for one query. Mount it with `key={query}` so a new search starts clean. */
export default function WebResults({ query }) {
  const { t } = useI18n()
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const [items, setItems] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [status, setStatus] = useState('loading') // 'loading' | 'ready' | 'error' | 'limit'

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    searchWeb(query, page, controller.signal)
      .then((result) => {
        setItems((current) => {
          const known = new Set(current.map((item) => item.id))
          return [...current, ...result.items.filter((item) => !known.has(item.id))]
        })
        setHasMore(result.hasMore)
        setStatus('ready')
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setStatus(failure.rateLimited ? 'limit' : 'error')
      })
    return () => controller.abort()
  }, [query, page, attempt])

  const failed = status === 'error' || status === 'limit'

  return (
    <section aria-busy={status === 'loading'} className="space-y-6">
      <p className="text-xs text-muted">{t('web.credit')}</p>
      {items.length > 0 && <Masonry items={items} />}

      {status === 'loading' && (
        <div role="status">
          <span className="sr-only">{t('web.loading')}</span>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="skeleton block h-48 rounded-card" />
            ))}
          </div>
        </div>
      )}

      {failed && (
        <EmptyState icon={WifiOff} title={t('web.errorTitle')} message={t(status === 'limit' ? 'web.limit' : 'web.error')}>
          <button type="button" className="btn-primary" onClick={() => setAttempt((n) => n + 1)}>
            {t('web.retry')}
          </button>
        </EmptyState>
      )}

      {status === 'ready' && items.length === 0 && (
        <EmptyState icon={SearchX} title={t('search.emptyTitle')} message={t('web.empty')} />
      )}

      {status === 'ready' && hasMore && (
        <div className="flex justify-center">
          <button type="button" className="btn-outline" onClick={() => setPage((n) => n + 1)}>
            {t('common.loadMore')}
          </button>
        </div>
      )}
    </section>
  )
}
