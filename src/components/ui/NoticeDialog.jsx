import Modal from './Modal.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** An explanation with a single button. `title` and `message` may be plain text or `msg()` descriptors. */
export default function NoticeDialog({ title, message, onClose }) {
  const { t, tx } = useI18n()
  return (
    <Modal
      title={tx(title)}
      size="sm"
      role="alertdialog"
      onClose={onClose}
      footer={
        <button type="button" className="btn-primary" data-autofocus onClick={onClose}>
          {t('common.ok')}
        </button>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{tx(message)}</p>
    </Modal>
  )
}
