import { Link, useSearchParams } from 'react-router-dom'
import { LayoutGrid, Plus } from 'lucide-react'
import BoardCard from '../components/boards/BoardCard.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import SortControl from '../components/ui/SortControl.jsx'
import { useStore } from '../context/StoreContext.jsx'
import { useBoardActions } from '../hooks/useBoardActions.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useI18n } from '../i18n/I18nContext.jsx'
import { msg } from '../i18n/core.js'

const OPTIONS = [
  { value: 'recent', label: msg('sort.recent') },
  { value: 'name', label: msg('sort.az') },
]

export default function Collections() {
  const { boards, saved } = useStore()
  const { createBoard } = useBoardActions()
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') === 'name' ? 'name' : 'recent'
  const { t } = useI18n()
  useDocumentTitle(t('collections.title'))

  const sorted = [...boards].sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt,
  )

  return (
    <div className="page-wrap pt-6 sm:pt-8">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl sm:text-6xl">{t('collections.title')}</h1>
          <p className="mt-2 text-muted">
            {t('count.boards', { count: boards.length })} ·{' '}
            <Link to="/profile?tab=saved" className="font-semibold text-accent underline-offset-2 hover:underline">
              {t('count.savedIdeas', { count: saved.length })}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {boards.length > 1 && (
            <SortControl
              label={t('sort.boards')}
              options={OPTIONS}
              value={sort}
              onChange={(value) => setParams({ sort: value }, { replace: true })}
            />
          )}
          <button type="button" className="btn-primary" onClick={createBoard}>
            <Plus size={17} aria-hidden="true" />
            {t('board.new')}
          </button>
        </div>
      </header>

      {boards.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title={t('collections.emptyTitle')}
          message={t('collections.emptyMessage')}
        >
          <button type="button" className="btn-primary" onClick={createBoard}>
            <Plus size={17} aria-hidden="true" />
            {t('board.createButton')}
          </button>
          <Link to="/explore" className="btn-outline">
            {t('collections.findIdeas')}
          </Link>
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3 2xl:grid-cols-4">
          {sorted.map((board) => (
            <li key={board.id} className="min-w-0">
              <BoardCard board={board} />
            </li>
          ))}
          <li className="min-w-0">
            <button
              type="button"
              onClick={createBoard}
              className="flex h-full min-h-[12rem] w-full flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-sand bg-cream/60 text-muted transition hover:bg-cream hover:text-ink"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-beige">
                <Plus size={24} aria-hidden="true" />
              </span>
              <span className="font-serif text-2xl font-semibold">{t('board.createA')}</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
