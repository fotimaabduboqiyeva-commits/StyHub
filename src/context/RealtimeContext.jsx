import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import { api } from '../lib/api.js'
import { createSocket } from '../lib/socket.js'
import { useVisibleInterval } from '../hooks/useVisibleInterval.js'
import { readJSON, writeStorage } from '../lib/storage.js'
import { seenFollowersKey as seenKey } from '../lib/accountState.js'

const RealtimeContext = createContext(null)

const POLL_MS = 5000
const EMPTY_COUNTERS = { unreadMessages: 0, followers: 0, following: 0 }

/**
 * Everything that is "live": the shared WebSocket, the counters behind the header badges, and the
 * newest followers. While the socket is down the counters are polled every 5 seconds instead.
 */
export function RealtimeProvider({ children }) {
  const { user, refreshUser, endForAccountEvent } = useAuth()
  const userId = user?.id ?? null
  const [connected, setConnected] = useState(false)
  const [counters, setCounters] = useState(EMPTY_COUNTERS)
  const [recentFollowers, setRecentFollowers] = useState([])
  const [seen, setSeen] = useState([])
  const listeners = useRef(new Set())
  const countersTimer = useRef(0)
  const handlers = useRef({})
  handlers.current = { refreshUser, endForAccountEvent }

  const fetchCounters = useCallback(async () => {
    try {
      const data = await api('/me/counters')
      setCounters({
        unreadMessages: Number(data.unreadMessages) || 0,
        followers: Number(data.followers) || 0,
        following: Number(data.following) || 0,
      })
    } catch {
      // Keeps the last known numbers; the next poll or event tries again.
    }
  }, [])

  /** Asks for fresh counters shortly, merging bursts of events into one request. */
  const refreshCounters = useCallback(() => {
    window.clearTimeout(countersTimer.current)
    countersTimer.current = window.setTimeout(fetchCounters, 150)
  }, [fetchCounters])

  const fetchFollowers = useCallback(async () => {
    try {
      const data = await api('/me/followers?limit=5')
      setRecentFollowers(data.users)
    } catch {
      // Not critical: the bell just shows no followers.
    }
  }, [])

  const subscribe = useCallback((listener) => {
    listeners.current.add(listener)
    return () => listeners.current.delete(listener)
  }, [])

  // One socket for the whole logged-in session.
  useEffect(() => {
    if (!userId) {
      setConnected(false)
      setCounters(EMPTY_COUNTERS)
      setRecentFollowers([])
      return undefined
    }
    const socket = createSocket({
      onStatus: setConnected,
      onRejected: () => handlers.current.refreshUser(),
      onEvent: (frame) => {
        if (frame.type === 'account') {
          handlers.current.endForAccountEvent(frame.status)
          return
        }
        listeners.current.forEach((listener) => listener(frame))
        if (['message', 'message_deleted', 'read', 'follow', 'unfollow'].includes(frame.type)) refreshCounters()
        if (frame.type === 'follow' || frame.type === 'unfollow') fetchFollowers()
      },
    })
    socket.start()
    return () => {
      socket.stop()
      window.clearTimeout(countersTimer.current)
    }
  }, [userId, refreshCounters, fetchFollowers])

  // Counters: once when the link comes up, and every 5 seconds while it is down (only in a visible tab).
  useEffect(() => {
    if (userId) fetchCounters()
  }, [userId, connected, fetchCounters])
  // The listener below already refreshes when the tab comes back.
  useVisibleInterval(fetchCounters, userId && !connected ? POLL_MS : null, { refreshOnVisible: false })

  useEffect(() => {
    if (!userId) return undefined
    const onVisible = () => document.visibilityState === 'visible' && fetchCounters()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, fetchCounters])

  // The newest followers, refreshed whenever their number changes.
  useEffect(() => {
    if (userId) fetchFollowers()
  }, [userId, counters.followers, fetchFollowers])

  useEffect(() => {
    const stored = userId ? readJSON(seenKey(userId)) : null
    setSeen(Array.isArray(stored) ? stored : [])
  }, [userId])

  const markFollowersSeen = useCallback(() => {
    if (!userId) return
    setSeen((previous) => {
      const next = [...new Set([...recentFollowers.map((u) => u.id), ...previous])].slice(0, 200)
      writeStorage(seenKey(userId), JSON.stringify(next))
      return next
    })
  }, [userId, recentFollowers])

  const unseenFollowers = useMemo(() => recentFollowers.filter((u) => !seen.includes(u.id)), [recentFollowers, seen])

  const value = useMemo(
    () => ({
      connected,
      counters,
      recentFollowers,
      unseenFollowers,
      unreadMessages: counters.unreadMessages,
      refreshCounters,
      markFollowersSeen,
      subscribe,
      POLL_MS,
    }),
    [connected, counters, recentFollowers, unseenFollowers, refreshCounters, markFollowersSeen, subscribe],
  )

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useRealtime() {
  const value = useContext(RealtimeContext)
  if (!value) throw new Error('useRealtime must be used inside RealtimeProvider')
  return value
}
