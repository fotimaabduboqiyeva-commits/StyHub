import { useState } from 'react'
import { Bookmark, Check, Images, Lock, Plus } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import { useStore } from '../../context/StoreContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useImageActions } from '../../hooks/useImageActions.js'
import { imageById } from '../../data/library.js'
import { thumbUrl } from '../../lib/images.js'
import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'
import { LIMITS } from '../../lib/state.js'

function Thumb({ imageId }) {
  const image = imageId ? imageById(imageId) : null
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-beige text-muted">
      {image ? (
        <img src={thumbUrl(image.photo)} alt="" className="h-full w-full object-cover" />
      ) : (
        <Images size={18} aria-hidden="true" />
      )}
    </span>
  )
}

export default function SaveToBoardModal({ imageId, onClose }) {
  const { boards, isSaved, actions } = useStore()
  const { toast } = useToast()
  const { toggleSave } = useImageActions()
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const image = imageById(imageId)
  if (!image) return null
  const saved = isSaved(imageId)

  const toggleBoard = (board) => {
    if (board.imageIds.includes(imageId)) {
      actions.removeFromBoard(board.id, imageId)
      toast(msg('toast.removedFromBoard', { board: board.name }), { key: 'board-toggle' })
    } else {
      actions.addToBoard(board.id, imageId)
      toast(msg('toast.addedToBoard', { board: board.name }), { key: 'board-toggle' })
    }
  }

  const createAndAdd = (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('saveDialog.nameRequired')
      return
    }
    if (boards.some((b) => b.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('boardForm.nameTaken')
      return
    }
    const id = actions.createBoard({ name: trimmed })
    actions.addToBoard(id, imageId)
    toast(msg('toast.addedToBoard', { board: trimmed }), { key: 'board-toggle' })
    setName('')
  }

  return (
    <Modal
      title={t('saveDialog.title')}
      description={image.title}
      size="sm"
      onClose={onClose}
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          {t('common.done')}
        </button>
      }
    >
      <button
        type="button"
        data-autofocus
        aria-pressed={saved}
        onClick={() => toggleSave(image)}
        className={cx('btn w-full', saved ? 'bg-ink text-page' : 'bg-beige text-ink hover:bg-beige/70')}
      >
        <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        {t(saved ? 'pin.savedTitle' : 'saveDialog.quickSave')}
      </button>

      <h3 className="mb-2 mt-5 font-sans text-xs font-bold uppercase tracking-widest text-muted">{t('saveDialog.yourBoards')}</h3>
      {boards.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-sand p-4 text-sm text-muted">
          {t('saveDialog.noBoards')}
        </p>
      ) : (
        <ul className="space-y-1">
          {boards.map((board) => {
            const included = board.imageIds.includes(imageId)
            return (
              <li key={board.id}>
                <button
                  type="button"
                  aria-pressed={included}
                  onClick={() => toggleBoard(board)}
                  className="menu-item !px-2"
                >
                  <Thumb imageId={board.imageIds.find((id) => id !== imageId) ?? board.imageIds[0]} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-semibold">{board.name}</span>
                      {board.private && <Lock size={12} className="shrink-0 text-muted" aria-label={t('board.privateShort')} />}
                    </span>
                    <span className="block text-xs font-normal text-muted">{t('count.ideas', { count: board.imageIds.length })}</span>
                  </span>
                  <span
                    className={cx(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition',
                      included ? 'border-ink bg-ink text-page' : 'border-sand text-muted',
                    )}
                    aria-hidden="true"
                  >
                    {included ? <Check size={15} /> : <Plus size={15} />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <form onSubmit={createAndAdd} noValidate className="mt-5">
        <label className="block text-sm font-semibold" htmlFor="quick-board-name">
          {t('board.new')}
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id="quick-board-name"
            className="field min-w-0 !py-2.5"
            value={name}
            maxLength={LIMITS.boardName}
            placeholder={t('saveDialog.namePlaceholder')}
            onChange={(e) => {
              setName(e.target.value)
              setError('')
            }}
          />
          <button type="submit" className="btn-outline shrink-0">
            {t('saveDialog.create')}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm font-medium text-danger">
            {t(error)}
          </p>
        )}
      </form>
    </Modal>
  )
}
