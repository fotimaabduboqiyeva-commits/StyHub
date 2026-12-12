import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'

const UIContext = createContext(null)

/** Holds which global dialog is open; <DialogHost /> renders it. */
export function UIProvider({ children }) {
  const [dialog, setDialog] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()

  // Navigating (including the browser's back button) dismisses overlays.
  useEffect(() => {
    setDialog(null)
    setDrawerOpen(false)
  }, [location.key])

  const closeDialog = useCallback(() => setDialog(null), [])

  const value = useMemo(
    () => ({
      dialog,
      closeDialog,
      drawerOpen,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
      openBoardForm: (props = {}) => {
        setDrawerOpen(false)
        setDialog({ type: 'board-form', ...props })
      },
      openSaveDialog: (imageId) => setDialog({ type: 'save', imageId }),
      openAddImages: (boardId) => setDialog({ type: 'add-images', boardId }),
      /** Edits the signed-in user's profile. */
      openProfileForm: () => {
        setDrawerOpen(false)
        setDialog({ type: 'profile' })
      },
      /** The log in / sign up dialog. `mode` is 'login' or 'register'. */
      openAuth: (mode = 'login') => {
        setDrawerOpen(false)
        setDialog({ type: 'auth', mode })
      },
      openChangePassword: () => setDialog({ type: 'change-password' }),
      openDeleteAccount: () => setDialog({ type: 'delete-account' }),
      /** A message with one "OK" button. `title` and `message` may be `msg()` descriptors. */
      openNotice: (props) => setDialog({ type: 'notice', ...props }),
      openConfirm: (props) => setDialog({ type: 'confirm', ...props }),
    }),
    [dialog, closeDialog, drawerOpen],
  )

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

export const useUI = () => useContext(UIContext)
