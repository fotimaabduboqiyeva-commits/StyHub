// WebSocket push (/ws): presence and live events. The server only sends; the client may send "ping".
import { WebSocketServer } from 'ws'

const MAX_SOCKETS_PER_USER = 10
const HEARTBEAT_MS = 30_000
const MAX_SOCKETS_PER_IP = 20 // open connections (including unauthenticated handshakes) per client address

export function createHub({
  server,
  authenticate,
  originAllowed,
  onSeen,
  sessionValid = null,
  clientIp = (req) => req.socket.remoteAddress ?? 'unknown',
  sessionCheckMs = 60_000,
}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  const byUser = new Map() // userId -> Set<ws>
  const byIp = new Map() // ip -> number of open upgraded/upgrading sockets

  function reject(socket, status, text) {
    try {
      socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
    } catch {
      /* ignore */
    }
    socket.destroy()
  }

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {})
    let pathname = ''
    try {
      pathname = new URL(req.url, 'http://localhost').pathname
    } catch {
      /* fall through */
    }
    if (pathname !== '/ws') return reject(socket, 404, 'Not Found')
    // Browsers always send Origin on WebSocket handshakes: refuse other sites (cross-site WebSocket hijacking).
    if (req.headers.origin !== undefined && !originAllowed(req)) return reject(socket, 403, 'Forbidden')
    // Cap concurrent sockets per address so nobody can pile up unauthenticated connections.
    const ip = clientIp(req)
    const count = byIp.get(ip) ?? 0
    if (count >= MAX_SOCKETS_PER_IP) return reject(socket, 429, 'Too Many Requests')
    byIp.set(ip, count + 1)
    socket.once('close', () => {
      const n = (byIp.get(ip) ?? 1) - 1
      if (n > 0) byIp.set(ip, n)
      else byIp.delete(ip)
    })

    wss.handleUpgrade(req, socket, head, (ws) => {
      const auth = authenticate(req)
      if (!auth || auth.user.status !== 'active') {
        ws.close(4401, 'unauthorized')
        return
      }
      const set = byUser.get(auth.user.id) ?? new Set()
      if (set.size >= MAX_SOCKETS_PER_USER) {
        ws.close(1013, 'too many connections')
        return
      }
      ws.userId = auth.user.id
      ws.sessionHash = auth.sessionHash
      ws.isAlive = true
      set.add(ws)
      byUser.set(ws.userId, set)
      onSeen(ws.userId)

      ws.on('pong', () => {
        ws.isAlive = true
      })
      ws.on('message', (data, isBinary) => {
        if (isBinary) return
        const text = data.toString()
        if (text === 'ping' || text === '"ping"') ws.send('pong')
      })
      ws.on('error', () => {})
      ws.on('close', () => {
        const s = byUser.get(ws.userId)
        if (s) {
          s.delete(ws)
          if (s.size === 0) byUser.delete(ws.userId)
        }
        onSeen(ws.userId)
      })
    })
  })

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate()
        continue
      }
      ws.isAlive = false
      try {
        ws.ping()
      } catch {
        /* ignore */
      }
    }
  }, HEARTBEAT_MS)
  heartbeat.unref()

  // A socket outlives the request that opened it: drop it once its session expires, is revoked or the user is
  // no longer active (logout/password change/blocking also close sockets directly; this catches the rest).
  const sessionCheck = sessionValid
    ? setInterval(() => {
        for (const ws of wss.clients) {
          if (!ws.sessionHash || ws.readyState !== ws.OPEN) continue
          let valid = true
          try {
            valid = sessionValid(ws.sessionHash)
          } catch {
            /* database busy/closed: try again next round */
          }
          if (!valid) ws.close(4401, 'session ended')
        }
      }, sessionCheckMs)
    : null
  sessionCheck?.unref()

  return {
    isOnline: (userId) => byUser.has(userId),
    onlineUserIds: () => [...byUser.keys()],
    send(userId, payload) {
      const set = byUser.get(userId)
      if (!set) return
      const text = JSON.stringify(payload)
      for (const ws of set) if (ws.readyState === ws.OPEN) ws.send(text)
    },
    // Closes every socket of a user (except those of one session), optionally telling them why first.
    closeUser(userId, { event, exceptSession } = {}) {
      const set = byUser.get(userId)
      if (!set) return
      const text = event ? JSON.stringify(event) : null
      for (const ws of [...set]) {
        if (exceptSession && ws.sessionHash === exceptSession) continue
        if (text && ws.readyState === ws.OPEN) ws.send(text)
        ws.close(4401, 'session ended')
      }
    },
    closeSession(sessionHash) {
      for (const set of byUser.values()) {
        for (const ws of [...set]) if (ws.sessionHash === sessionHash) ws.close(4401, 'session ended')
      }
    },
    closeAll() {
      clearInterval(heartbeat)
      if (sessionCheck) clearInterval(sessionCheck)
      for (const ws of wss.clients) ws.close(1001, 'server shutting down')
    },
    forceCloseAll() {
      for (const ws of wss.clients) ws.terminate()
    },
  }
}
