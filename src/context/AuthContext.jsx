import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useToast } from './ToastContext.jsx'
import { useUI } from './UIContext.jsx'
import { api, setUnauthorizedHandler } from '../lib/api.js'
import { clearAccountData, clearCache, flushPendingState } from '../lib/accountState.js'
import { msg } from '../i18n/core.js'

const AuthContext = createContext(null)

// Pages that make no sense without an account.
const PRIVATE_PATH = /^\/(profile|messages|admin|people|u)(\/|$)/

/** Waits for a promise, but never longer than `ms`. */
const within = (promise, ms) => Promise.race([promise, new Promise((resolve) => window.setTimeout(resolve, ms))])

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const userRef = useRef(null)
  const { toast, clearToasts } = useToast()
  const { openNotice, closeDialog } = useUI()
  const navigate = useNavigate()
  const location = useLocation()
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname

  const set = useCallback((next) => {
    userRef.current = next
    setUser(next)
  }, [])

  /** Forgets the user in this browser only; the server already ended (or will end) the session. */
  const endLocally = useCallback(() => {
    set(null)
    clearToasts()
    if (PRIVATE_PATH.test(pathRef.current)) navigate('/', { replace: true })
  }, [set, clearToasts, navigate])

  // The first question of every visit: is there a valid session?
  useEffect(() => {
    let cancelled = false
    api('/auth/me')
      .then((data) => !cancelled && set(data.user))
      .catch(() => !cancelled && set(null))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [set])

  // A 401 anywhere logs the user out locally, once.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!userRef.current) return
      endLocally()
      toast(msg('auth.sessionEnded'), { key: 'session', tone: 'info' })
    })
    return () => setUnauthorizedHandler(null)
  }, [endLocally, toast])

  const login = useCallback(
    async (username, password) => {
      const data = await api('/auth/login', { method: 'POST', body: { username, password } })
      set(data.user)
      return data.user
    },
    [set],
  )

  const loginWithGoogle = useCallback(
    async (credential) => {
      const data = await api('/auth/google', { method: 'POST', body: { credential } })
      set(data.user)
      return data
    },
    [set],
  )

  const register = useCallback(
    async ({ username, password, displayName }) => {
      const body = { username, password }
      if (displayName) body.displayName = displayName
      const data = await api('/auth/register', { method: 'POST', body })
      set(data.user)
      return data.user
    },
    [set],
  )

  const logout = useCallback(async () => {
    const id = userRef.current?.id
    // Upload what is still waiting while the session is valid.
    await within(flushPendingState(), 4000)
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch {
      // The cookie may already be gone; the local logout happens anyway.
    }
    // The next person on this browser must not see this account's cached data.
    if (id) clearAccountData(id)
    endLocally()
  }, [endLocally])

  /** The server said the account was blocked or deleted (a WebSocket `account` event). */
  const endForAccountEvent = useCallback(
    (status) => {
      if (!userRef.current) return
      if (status === 'deleted') clearCache(userRef.current.id)
      endLocally()
      closeDialog()
      openNotice({
        title: msg(status === 'deleted' ? 'account.event.deletedTitle' : 'account.event.blockedTitle'),
        message: msg(status === 'deleted' ? 'account.event.deleted' : 'account.event.blocked'),
      })
    },
    [endLocally, closeDialog, openNotice],
  )

  const refreshUser = useCallback(async () => {
    try {
      const data = await api('/auth/me')
      set(data.user)
      return data.user
    } catch (error) {
      if (error.status === 401) set(null)
      return userRef.current
    }
  }, [set])

  const updateProfile = useCallback(
    async (fields) => {
      const data = await api('/me', { method: 'PATCH', body: fields })
      set(data.user)
      return data.user
    },
    [set],
  )

  const deleteAccount = useCallback(
    async (password) => {
      const id = userRef.current?.id
      // Accounts made with Google have no password: they confirm with their username.
      const body = userRef.current?.hasPassword === false ? { confirm: password } : { password }
      await api('/me', { method: 'DELETE', body })
      if (id) clearCache(id)
      endLocally()
    },
    [endLocally],
  )

  const changePassword = useCallback(
    async (current, next) => {
      await api('/me/password', { method: 'PUT', body: current == null ? { next } : { current, next } })
      await refreshUser()
    },
    [refreshUser],
  )

  const value = useMemo(
    () => ({
      user,
      loading,
      isAdmin: user?.role === 'admin',
      login,
      loginWithGoogle,
      register,
      logout,
      refreshUser,
      updateProfile,
      deleteAccount,
      changePassword,
      endForAccountEvent,
    }),
    [user, loading, login, loginWithGoogle, register, logout, refreshUser, updateProfile, deleteAccount, changePassword, endForAccountEvent],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
