import Modal from './Modal.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** `title`, `message` and `confirmLabel` may be plain text or `msg()` descriptors. */
export default function ConfirmDialog({ title, message, confirmLabel, onConfirm, onClose }) {
  const { t, tx } = useI18n()

  return (
    <Modal
      title={tx(title)}
      size="sm"
      role="alertdialog"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" data-autofocus onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              onClose()
              onConfirm()
            }}
          >
            {confirmLabel ? tx(confirmLabel) : t('common.confirm')}
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{tx(message)}</p>
    </Modal>
  )
}
