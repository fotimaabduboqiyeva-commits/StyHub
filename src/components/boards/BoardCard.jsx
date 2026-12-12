import { Link } from 'react-router-dom'
import { Lock, Pencil, Trash2 } from 'lucide-react'
import BoardCover from './BoardCover.jsx'
import { useBoardActions } from '../../hooks/useBoardActions.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

export default function BoardCard({ board }) {
  const { editBoard, confirmDelete } = useBoardActions()
  const { t, timeAgo } = useI18n()

  return (
    <article className="group min-w-0 rounded-3xl border border-line bg-surface p-2.5 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
      <Link to={`/collections/${board.id}`} className="block rounded-card" aria-label={t('board.open', { name: board.name })}>
        <BoardCover imageIds={board.imageIds} />
      </Link>
      <div className="flex items-start gap-2 px-1.5 pb-1 pt-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-2xl leading-tight">
            <Link to={`/collections/${board.id}`} className="truncate rounded hover:text-accent">
              {board.name}
            </Link>
            {board.private && (
              <span className="shrink-0 text-muted" title={t('board.private')}>
                <Lock size={14} aria-hidden="true" />
                <span className="sr-only">{t('board.private')}</span>
              </span>
            )}
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted">
            {t('count.ideas', { count: board.imageIds.length })} ·{' '}
            {t('board.updated', { time: timeAgo(board.updatedAt) })}
          </p>
        </div>
        <button type="button" className="icon-btn !h-9 !w-9" aria-label={t('board.editName', { name: board.name })} onClick={() => editBoard(board.id)}>
          <Pencil size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn !h-9 !w-9 hover:!text-danger"
          aria-label={t('board.deleteName', { name: board.name })}
          onClick={() => confirmDelete(board)}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
    </article>
  )
}
