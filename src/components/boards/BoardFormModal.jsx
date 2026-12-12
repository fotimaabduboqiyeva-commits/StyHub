import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Modal from '../ui/Modal.jsx'
import { useStore } from '../../context/StoreContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { LIMITS } from '../../lib/state.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'

/** Create a new board, or edit an existing one when `boardId` is given. */
export default function BoardFormModal({ boardId, goToBoard, onClose }) {
  const { boards, actions } = useStore()
  const { toast } = useToast()
  const { t } = useI18n()
  const navigate = useNavigate()
  const board = boards.find((b) => b.id === boardId)
  const [name, setName] = useState(board?.name ?? '')
  const [description, setDescription] = useState(board?.description ?? '')
  const [isPrivate, setPrivate] = useState(board?.private ?? false)
  const [error, setError] = useState('')
  const formId = useId()
  const errorId = useId()

  const submit = (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('boardForm.nameRequired')
      return
    }
    if (boards.some((b) => b.id !== boardId && b.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('boardForm.nameTaken')
      return
    }
    const fields = { name: trimmed, description, private: isPrivate }
    if (board) {
      actions.editBoard(board.id, fields)
      toast(msg('boardForm.updated'), { key: 'board-form' })
      onClose()
      return
    }
    const id = actions.createBoard(fields)
    toast(msg('boardForm.created', { name: trimmed }), { key: 'board-form' })
    onClose()
    if (goToBoard) navigate(`/collections/${id}`)
  }

  return (
    <Modal
      title={t(board ? 'boardForm.editTitle' : 'boardForm.createTitle')}
      description={board ? undefined : t('boardForm.intro')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" form={formId} className="btn-primary">
            {t(board ? 'common.saveChanges' : 'boardForm.createTitle')}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">{t('boardForm.name')}</span>
          <input
            className="field"
            data-autofocus
            value={name}
            maxLength={LIMITS.boardName}
            placeholder={t('boardForm.namePlaceholder')}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => {
              setName(e.target.value)
              setError('')
            }}
          />
        </label>
        {error && (
          <p id={errorId} role="alert" className="-mt-2 text-sm font-medium text-danger">
            {t(error)}
          </p>
        )}
        <label className="block">
          <span className="mb-1.5 flex justify-between text-sm font-semibold">
            {t('boardForm.description')}
            <span className="font-normal text-muted">
              {description.length}/{LIMITS.boardDescription}
            </span>
          </span>
          <textarea
            className="field min-h-[5.5rem] resize-y"
            value={description}
            maxLength={LIMITS.boardDescription}
            placeholder={t('boardForm.descriptionPlaceholder')}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface p-4">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 accent-[rgb(var(--c-accent))]"
            checked={isPrivate}
            onChange={(e) => setPrivate(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-semibold">{t('board.private')}</span>
            <span className="block text-xs text-muted">{t('boardForm.privateHint')}</span>
          </span>
        </label>
      </form>
    </Modal>
  )
}
