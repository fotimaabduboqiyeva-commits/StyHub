import { useUI } from '../../context/UIContext.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import NoticeDialog from '../ui/NoticeDialog.jsx'
import BoardFormModal from '../boards/BoardFormModal.jsx'
import SaveToBoardModal from '../boards/SaveToBoardModal.jsx'
import AddImagesModal from '../boards/AddImagesModal.jsx'
import ProfileFormModal from '../profile/ProfileFormModal.jsx'
import ChangePasswordModal from '../profile/ChangePasswordModal.jsx'
import DeleteAccountModal from '../profile/DeleteAccountModal.jsx'
import AuthDialog from '../auth/AuthDialog.jsx'

const DIALOGS = {
  confirm: ConfirmDialog,
  notice: NoticeDialog,
  'board-form': BoardFormModal,
  save: SaveToBoardModal,
  'add-images': AddImagesModal,
  profile: ProfileFormModal,
  'change-password': ChangePasswordModal,
  'delete-account': DeleteAccountModal,
  auth: AuthDialog,
}

export default function DialogHost() {
  const { dialog, closeDialog } = useUI()
  if (!dialog) return null
  const { type, ...props } = dialog
  const Component = DIALOGS[type]
  return <Component key={type} {...props} onClose={closeDialog} />
}
