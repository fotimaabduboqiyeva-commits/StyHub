import { useCallback } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useUI } from '../context/UIContext.jsx'

/**
 * The single rule for actions that belong to an account (like, save, boards, follow, comment, chat):
 * guests get the "Log in / Sign up" dialog instead. Returns true when the action may go ahead.
 * While the first login check is still running nothing is allowed and no dialog is shown.
 */
export function useRequireLogin() {
  const { user, loading } = useAuth()
  const { openAuth } = useUI()

  return useCallback(() => {
    if (user) return true
    if (!loading) openAuth('login')
    return false
  }, [user, loading, openAuth])
}
