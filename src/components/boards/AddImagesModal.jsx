import { useMemo, useState } from 'react'
import { Check, Plus, SearchX } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import SmartImage from '../gallery/SmartImage.jsx'
import SortControl from '../ui/SortControl.jsx'
import { useStore } from '../../context/StoreContext.jsx'
import { imagesByIds, MIXED_IMAGES } from '../../data/library.js'
import { searchImages } from '../../lib/search.js'
import { cropUrl } from '../../lib/images.js'
import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'

const PAGE = 24
const SOURCES = [
  { value: 'saved', label: msg('common.saved') },
  { value: 'all', label: msg('sort.allIdeas') },
]

export default function AddImagesModal({ boardId, onClose }) {
  const { boards, saved, actions } = useStore()
  const board = boards.find((b) => b.id === boardId)
  // Snapshot of saved items, so tiles do not jump around while selecting.
  const [savedAtOpen] = useState(() => saved.filter((id) => !board?.imageIds.includes(id)))
  const [source, setSource] = useState(() => (savedAtOpen.length ? 'saved' : 'all'))
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const { lang, t } = useI18n()

  const results = useMemo(() => {
    const pool = source === 'saved' ? imagesByIds(savedAtOpen) : MIXED_IMAGES
    if (!query.trim()) return pool
    const allowed = new Set(pool.map((i) => i.id))
    return searchImages(query, lang).filter((i) => allowed.has(i.id))
  }, [source, savedAtOpen, query, lang])

  if (!board) return null
  const onBoard = new Set(board.imageIds)

  return (
    <Modal
      title={t('board.addIdeas')}
      description={t('addIdeas.description', { name: board.name })}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <p className="mr-auto text-sm font-medium text-muted" aria-live="polite">
            {t('count.ideasOnBoard', { count: board.imageIds.length })}
          </p>
          <button type="button" className="btn-primary" onClick={onClose}>
            {t('common.done')}
          </button>
        </>
      }
    >
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 bg-page px-1 pb-3 pt-1">
        <input
          type="search"
          data-autofocus
          className="field min-w-[12rem] flex-1 !py-2.5"
          placeholder={t('addIdeas.placeholder')}
          aria-label={t('addIdeas.filterLabel')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
        />
        <SortControl
          label={t('sort.source')}
          options={SOURCES}
          value={source}
          onChange={(value) => {
            setSource(value)
            setLimit(PAGE)
          }}
        />
      </div>

      {results.length === 0 ? (
        <EmptyState
          icon={SearchX}
          headingLevel={3}
          title={t(query ? 'addIdeas.noMatch' : 'addIdeas.noSaved')}
          message={t(query ? 'addIdeas.tryDifferent' : 'addIdeas.allAdded')}
        >
          {source === 'saved' && (
            <button type="button" className="btn-secondary" onClick={() => setSource('all')}>
              {t('addIdeas.browseAll')}
            </button>
          )}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {results.slice(0, limit).map((image) => {
            const selected = onBoard.has(image.id)
            return (
              <li key={image.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  aria-label={selected ? t('addIdeas.onBoard', { title: image.title }) : image.title}
                  title={image.title}
                  onClick={() =>
                    selected ? actions.removeFromBoard(board.id, image.id) : actions.addToBoard(board.id, image.id)
                  }
                  className={cx(
                    'relative block aspect-square w-full overflow-hidden rounded-2xl ring-offset-2 ring-offset-page transition',
                    selected && 'ring-[3px] ring-accent',
                  )}
                >
                  <SmartImage src={cropUrl(image.photo, 320, 1)} alt="" />
                  <span
                    aria-hidden="true"
                    className={cx(
                      'absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full shadow-soft',
                      selected ? 'bg-[#292522] text-[#faf8f5]' : 'bg-[#fffdfb]/90 text-[#292522]',
                    )}
                  >
                    {selected ? <Check size={15} /> : <Plus size={15} />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {results.length > limit && (
        <div className="flex justify-center pt-4">
          <button type="button" className="btn-secondary" onClick={() => setLimit((n) => n + PAGE)}>
            {t('common.loadMore')}
          </button>
        </div>
      )}
    </Modal>
  )
}
