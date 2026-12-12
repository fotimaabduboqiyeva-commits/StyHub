import { useCallback, useEffect, useState } from 'react'
import { useRealtime } from '../context/RealtimeContext.jsx'
import { useVisibleInterval } from './useVisibleInterval.js'
import { api } from '../lib/api.js'

/**
 * The conversation list (GET /api/chats), kept fresh by WebSocket events,
 * or by polling every 5 seconds while the socket is down.
 * `openUserId` is the conversation on screen: its unread count stays 0.
 */
export function useChats(openUserId) {
  const { connected, subscribe, POLL_MS } = useRealtime()
  const [chats, setChats] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    try {
      const data = await api('/chats')
      setChats(data.chats)
      setError(null)
    } catch (failure) {
      if (!quiet) setError(failure)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Paused while the tab is hidden; refreshes at once when it is shown again.
  useVisibleInterval(() => load(true), connected ? null : POLL_MS)

  useEffect(
    () =>
      subscribe((frame) => {
        if (frame.type === 'message') {
          let known = false
          setChats((list) => {
            const index = list.findIndex((c) => c.user.id === frame.chatUserId)
            if (index < 0) return list
            known = true
            const entry = list[index]
            const incoming = !frame.message.fromMe && frame.chatUserId !== openUserId
            const next = { ...entry, lastMessage: frame.message, unread: incoming ? entry.unread + 1 : entry.unread }
            return [next, ...list.filter((_, i) => i !== index)]
          })
          // A conversation we do not have yet: ask the server.
          window.setTimeout(() => !known && load(true), 0)
        } else if (frame.type === 'message_deleted') {
          setChats((list) =>
            list.map((c) =>
              c.user.id === frame.chatUserId && c.lastMessage?.id === frame.id
                ? { ...c, lastMessage: { ...c.lastMessage, deleted: true, text: '' } }
                : c,
            ),
          )
        }
      }),
    [subscribe, openUserId, load],
  )

  const markRead = useCallback(
    (userId) => setChats((list) => list.map((c) => (c.user.id === userId ? { ...c, unread: 0 } : c))),
    [],
  )

  /** A message I just sent from this tab (the socket does not echo it back). */
  const bump = useCallback((user, message) => {
    setChats((list) => {
      const entry = list.find((c) => c.user.id === user.id)
      const next = { user: entry?.user ?? user, lastMessage: message, unread: 0 }
      return [next, ...list.filter((c) => c.user.id !== user.id)]
    })
  }, [])

  return { chats, loading, error, reload: load, markRead, bump }
}
