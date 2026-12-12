import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Globe, ImagePlus, LayoutGrid, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import Masonry from '../components/gallery/Masonry.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { useStore } from '../context/StoreContext.jsx'
import { useUI } from '../context/UIContext.jsx'
import { useBoardActions } from '../hooks/useBoardActions.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { imagesByIds } from '../data/library.js'
import { useI18n } from '../i18n/I18nContext.jsx'

export default function BoardDetail() {
  const { boardId } = useParams()
  const { boards } = useStore()
  const { openAddImages } = useUI()
  const { editBoard, confirmDelete } = useBoardActions()
  const board = boards.find((b) => b.id === boardId)
  const { t, timeAgo } = useI18n()
  useDocumentTitle(board?.name ?? t('board.notFound'))

  if (!board) {
    return (
      <div className="page-wrap pt-8">
        <EmptyState
          headingLevel={1}
          icon={LayoutGrid}
          title={t('board.notFound')}
          message={t('board.notFoundMessage')}
        >
          <Link to="/collections" className="btn-primary">
            {t('board.goToCollections')}
          </Link>
        </EmptyState>
      </div>
    )
  }

  const images = imagesByIds(board.imageIds)
  const Visibility = board.private ? Lock : Globe

  return (
    <div className="page-wrap pt-5 sm:pt-7">
      <Link to="/collections" className="inline-flex items-center gap-1.5 rounded-full text-sm font-bold text-accent hover:underline">
        <ArrowLeft size={15} aria-hidden="true" />
        {t('board.all')}
      </Link>

      <header className="mx-auto mb-8 mt-4 flex max-w-2xl flex-col items-center text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-beige px-3 py-1 text-xs font-bold">
          <Visibility size={13} aria-hidden="true" />
          {t(board.private ? 'board.private' : 'board.public')}
        </span>
        <h1 className="mt-3 max-w-full break-words text-5xl sm:text-6xl">{board.name}</h1>
        {board.description && <p className="mt-3 max-w-full break-words text-muted">{board.description}</p>}
        <p className="mt-2 text-sm text-muted">
          {t('count.ideas', { count: images.length })} · {t('board.updated', { time: timeAgo(board.updatedAt) })}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn-primary" onClick={() => openAddImages(board.id)}>
            <ImagePlus size={16} aria-hidden="true" />
            {t('board.addIdeas')}
          </button>
          <button type="button" className="btn-outline" onClick={() => editBoard(board.id)}>
            <Pencil size={15} aria-hidden="true" />
            {t('common.edit')}
          </button>
          <button type="button" className="btn-outline hover:!text-danger" onClick={() => confirmDelete(board)}>
            <Trash2 size={15} aria-hidden="true" />
            {t('common.delete')}
          </button>
        </div>
      </header>

      {images.length ? (
        <Masonry items={images} board={board} />
      ) : (
        <EmptyState
          icon={ImagePlus}
          title={t('board.emptyTitle')}
          message={t('board.emptyMessage')}
        >
          <button type="button" className="btn-primary" onClick={() => openAddImages(board.id)}>
            <Plus size={16} aria-hidden="true" />
            {t('board.addIdeas')}
          </button>
          <Link to="/explore" className="btn-outline">
            {t('common.exploreIdeas')}
          </Link>
        </EmptyState>
      )}
    </div>
  )
}
