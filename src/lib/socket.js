// One WebSocket to /ws: reconnects with exponential back-off, pings every 30 seconds.
const PING_MS = 30_000
const MIN_DELAY = 1000
const MAX_DELAY = 30_000
const UNAUTHORIZED = 4401

/**
 * `onEvent(frame)` gets every JSON frame, `onStatus(connected)` every change of the link and
 * `onRejected()` the server's "not logged in" close (no more retries then).
 */
export function createSocket({ onEvent, onStatus, onRejected }) {
  let socket = null
  let stopped = true
  let attempt = 0
  let reconnectTimer = 0
  let pingTimer = 0

  const url = () => `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`

  const clearTimers = () => {
    window.clearTimeout(reconnectTimer)
    window.clearInterval(pingTimer)
  }

  const connect = () => {
    if (stopped) return
    let current
    try {
      current = new WebSocket(url())
    } catch {
      scheduleReconnect()
      return
    }
    socket = current
    current.onopen = () => {
      if (socket !== current) return
      attempt = 0
      onStatus(true)
      window.clearInterval(pingTimer)
      pingTimer = window.setInterval(() => {
        if (current.readyState === WebSocket.OPEN) current.send('ping')
      }, PING_MS)
    }
    current.onmessage = (event) => {
      if (socket !== current) return
      try {
        const frame = JSON.parse(event.data)
        if (frame && typeof frame === 'object' && typeof frame.type === 'string') onEvent(frame)
      } catch {
        // "pong" and anything unreadable are ignored.
      }
    }
    current.onclose = (event) => {
      if (socket !== current) return
      socket = null
      window.clearInterval(pingTimer)
      onStatus(false)
      if (stopped) return
      if (event.code === UNAUTHORIZED) {
        stopped = true
        onRejected?.()
        return
      }
      scheduleReconnect()
    }
    current.onerror = () => {
      // The close event follows and does the work.
    }
  }

  function scheduleReconnect() {
    window.clearTimeout(reconnectTimer)
    const delay = Math.min(MAX_DELAY, MIN_DELAY * 2 ** attempt)
    attempt += 1
    // Jitter keeps many tabs from reconnecting in the same instant.
    reconnectTimer = window.setTimeout(connect, delay * (0.75 + Math.random() * 0.5))
  }

  return {
    start() {
      if (!stopped) return
      stopped = false
      attempt = 0
      connect()
    },
    stop() {
      stopped = true
      clearTimers()
      const current = socket
      socket = null
      if (current) {
        current.onclose = null
        current.close()
      }
      onStatus(false)
    },
  }
}
