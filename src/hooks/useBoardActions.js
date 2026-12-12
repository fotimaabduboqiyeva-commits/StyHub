import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../context/StoreContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { useUI } from '../context/UIContext.jsx'
import { useRequireLogin } from './useRequireLogin.js'
import { msg } from '../i18n/core.js'

export function useBoardActions() {
  const { actions } = useStore()
  const { toast } = useToast()
  const { openBoardForm, openConfirm } = useUI()
  const navigate = useNavigate()
  const location = useLocation()
  const requireLogin = useRequireLogin()

  return {
    /** Opens the create dialog and takes the user to the new board. */
    createBoard: () => requireLogin() && openBoardForm({ goToBoard: true }),
    editBoard: (boardId) => openBoardForm({ boardId }),
    confirmDelete: (board) =>
      openConfirm({
        title: msg('board.deleteTitle', { name: board.name }),
        message: msg('board.deleteMessage'),
        confirmLabel: msg('board.deleteConfirm'),
        onConfirm: () => {
          if (location.pathname === `/collections/${board.id}`) navigate('/collections', { replace: true })
          actions.deleteBoard(board.id)
          toast(msg('board.deleted', { name: board.name }), { key: `delete-${board.id}` })
        },
      }),
  }
}
