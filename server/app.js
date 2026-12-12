// STYLEHUB server: HTTP API, WebSocket hub and static files. See API.md for the contract.
import fs from 'node:fs'
import http from 'node:http'
import { resolveConfig, SESSION_MS } from './config.js'
import { openDatabase, transaction } from './db.js'
import { hashPassword, verifyPassword, verifyDummy, newToken, hashToken, RateLimiter } from './security.js'
import {
  HttpError,
  E,
  errorBody,
  parseCookies,
  readBody,
  sendJson,
  paging,
  clampInt,
} from './http-utils.js'
import {
  normalizeUsername,
  stripControl,
  usernameError,
  passwordError,
  displayNameError,
  bioError,
  photoError,
  messageError,
} from './validate.js'
import { createStaticHandler, contentSecurityPolicy } from './static.js'
import { createGoogleVerifier, GoogleTokenError, GoogleKeysError } from './google.js'
import { createHub } from './ws.js'
import { ensureAdmin, hasAdmin } from './admin-tools.js'

const COOKIE = 'sh_session'
const BODY_LIMIT = 100 * 1024
const PROFILE_LIMIT = 450 * 1024 // a photo can be 400,000 characters
const STATE_LIMIT = 2 * 1024 * 1024
const STATE_MAX_BYTES = 1.5 * 1024 * 1024
const ONLINE_MS = 2 * 60 * 1000
const TOUCH_MS = 60 * 1000
const MAX_SESSIONS_PER_USER = 20

const iso = (ms = Date.now()) => new Date(ms).toISOString()
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

const PUBLIC_SELECT = `
  SELECT u.id, u.username, u.display_name, u.bio, u.photo, u.created_at, u.last_seen_at,
    (SELECT COUNT(*) FROM follows f JOIN users x ON x.id = f.follower_id WHERE f.followee_id = u.id AND x.status = 'active') AS followers,
    (SELECT COUNT(*) FROM follows f JOIN users x ON x.id = f.followee_id WHERE f.follower_id = u.id AND x.status = 'active') AS following,
    EXISTS (SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = u.id) AS is_following,
    EXISTS (SELECT 1 FROM follows WHERE follower_id = u.id AND followee_id = ?) AS follows_you
  FROM users u`

const ADMIN_SELECT = `
  SELECT u.id, u.username, u.display_name, u.photo, u.role, u.status, u.created_at, u.last_seen_at,
    CASE WHEN u.google_sub IS NULL THEN 'password' ELSE 'google' END AS provider,
    (SELECT COUNT(*) FROM follows WHERE followee_id = u.id) AS followers,
    (SELECT COUNT(*) FROM follows WHERE follower_id = u.id) AS following,
    (SELECT COUNT(*) FROM messages WHERE from_id = u.id) AS messages_sent
  FROM users u`

const zeroCounts = () => ({ likes: 0, saved: 0, boards: 0, comments: 0 })

// The state blob is written by clients: parse defensively and accept any shape.
export function countState(json) {
  let s
  try {
    s = JSON.parse(json)
  } catch {
    return zeroCounts()
  }
  if (!isObject(s)) return zeroCounts()
  const len = (v) => (Array.isArray(v) ? v.length : 0)
  let comments = 0
  if (isObject(s.comments)) for (const v of Object.values(s.comments)) comments += len(v)
  return { likes: len(s.liked), saved: len(s.saved), boards: len(s.boards), comments }
}

// Which pictures people like and save: tallies the ids in every state blob (shapes are not trusted).
function tallyImages(json, liked, saved) {
  let s
  try {
    s = JSON.parse(json)
  } catch {
    return
  }
  if (!isObject(s)) return
  const add = (list, map) => {
    if (!Array.isArray(list)) return
    for (const id of new Set(list)) {
      if (typeof id !== 'string' && typeof id !== 'number') continue
      const key = String(id).slice(0, 40)
      map.set(key, (map.get(key) ?? 0) + 1)
    }
  }
  add(s.liked, liked)
  add(s.saved, saved)
}

const topOf = (map, n = 30) =>
  [...map.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, n)
    .map(([id, count]) => ({ id, count }))

function utcDays(count, now = Date.now()) {
  const d = new Date(now)
  const days = []
  for (let i = count - 1; i >= 0; i--) {
    days.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - i)).toISOString().slice(0, 10))
  }
  return days
}

export function createApp(cfg, db) {
  const stmtCache = new Map()
  const stmt = (sql) => {
    let s = stmtCache.get(sql)
    if (!s) {
      s = db.prepare(sql)
      stmtCache.set(sql, s)
    }
    return s
  }
  const L = cfg.limits
  const limiters = {
    loginIp: new RateLimiter({ max: L.loginIp, windowMs: L.loginWindowMs }),
    loginUser: new RateLimiter({ max: L.loginUser, windowMs: L.loginWindowMs }),
    registerIp: new RateLimiter({ max: L.registerIp, windowMs: L.registerWindowMs }),
    registerUser: new RateLimiter({ max: L.registerUser, windowMs: L.registerWindowMs }),
    password: new RateLimiter({ max: L.password, windowMs: L.passwordWindowMs }),
    messages: new RateLimiter({ max: L.messages, windowMs: L.messagesWindowMs }),
  }
  const google = Boolean(cfg.googleClientId)
  const verifyGoogle = google ? createGoogleVerifier({ clientId: cfg.googleClientId, fetchKeys: cfg.googleKeyFetcher ?? undefined }) : null
  const serveStatic = createStaticHandler(cfg.distDir, google)
  const baseCsp = contentSecurityPolicy([], google)

  // ---- request facts -------------------------------------------------------------------------------------------

  const clientIp = (req) => {
    if (cfg.trustProxy) {
      const xff = req.headers['x-forwarded-for']
      if (typeof xff === 'string') {
        const last = xff.split(',').pop().trim()
        if (last) return last
      }
    }
    return req.socket.remoteAddress ?? 'unknown'
  }

  const isSecure = (req) =>
    cfg.cookieSecure ||
    Boolean(req.socket.encrypted) ||
    (cfg.trustProxy && String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https')

  const allowedHosts = (req) => {
    const hosts = [req.headers.host]
    if (cfg.trustProxy && typeof req.headers['x-forwarded-host'] === 'string') hosts.push(req.headers['x-forwarded-host'].split(',')[0].trim())
    return hosts.filter(Boolean).map((h) => h.toLowerCase())
  }

  // Origin (or Referer) must be our own host. Used for every mutating request and the WebSocket handshake.
  const originAllowed = (req) => {
    const source = req.headers.origin ?? req.headers.referer
    if (typeof source !== 'string' || !source) return false
    let host
    try {
      host = new URL(source).host.toLowerCase()
    } catch {
      return false
    }
    return allowedHosts(req).includes(host)
  }

  const sessionCookie = (req, token, maxAgeSeconds) => {
    const parts = [`${COOKIE}=${token}`, 'HttpOnly', 'SameSite=Lax', 'Path=/', `Max-Age=${maxAgeSeconds}`]
    if (isSecure(req)) parts.push('Secure')
    return parts.join('; ')
  }

  // ---- users, sessions -----------------------------------------------------------------------------------------

  const lastTouch = new Map()
  function touch(userId, force = false) {
    const now = Date.now()
    const prev = lastTouch.get(userId)
    if (!force && prev !== undefined && now - prev < TOUCH_MS) return
    lastTouch.set(userId, now)
    stmt('UPDATE users SET last_seen_at = ? WHERE id = ?').run(iso(now), userId)
  }

  const hub = { current: null } // filled in once the HTTP server exists

  function authenticate(req) {
    const token = parseCookies(req.headers.cookie)[COOKIE]
    if (typeof token !== 'string' || token.length < 20 || token.length > 128) return null
    const sessionHash = hashToken(token)
    const row = stmt(
      `SELECT s.last_used_at AS session_used, u.id, u.username, u.display_name, u.role, u.status, u.last_seen_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    ).get(sessionHash, iso())
    if (!row) return null
    if (Date.now() - Date.parse(row.session_used) > TOUCH_MS) {
      stmt('UPDATE sessions SET last_used_at = ? WHERE token_hash = ?').run(iso(), sessionHash)
    }
    return { user: row, sessionHash }
  }

  // Cheap re-check for long-lived sockets: the session still exists, has not expired and its user is active.
  function sessionValid(sessionHash) {
    const row = stmt(
      'SELECT u.status FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
    ).get(sessionHash, iso())
    return row?.status === 'active'
  }

  function createSession(userId) {
    const token = newToken()
    const now = Date.now()
    stmt('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_used_at) VALUES (?, ?, ?, ?, ?)').run(
      hashToken(token),
      userId,
      iso(now),
      iso(now + SESSION_MS),
      iso(now),
    )
    stmt(
      `DELETE FROM sessions WHERE user_id = ? AND token_hash NOT IN
         (SELECT token_hash FROM sessions WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ${MAX_SESSIONS_PER_USER})`,
    ).run(userId, userId)
    return token
  }

  // Ends the user's sessions (all, or all except one) and closes the matching sockets.
  function endSessions(userId, exceptHash = null, event = null) {
    if (exceptHash) stmt('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(userId, exceptHash)
    else stmt('DELETE FROM sessions WHERE user_id = ?').run(userId)
    hub.current?.closeUser(userId, { event, exceptSession: exceptHash })
  }

  const selfJson = (u) => ({
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    bio: u.bio,
    photo: u.photo,
    role: u.role,
    createdAt: u.created_at,
    hasPassword: u.has_password === 1,
    provider: u.google_sub_set === 1 ? 'google' : 'password',
  })
  const getSelf = (id) =>
    stmt(
      `SELECT id, username, display_name, bio, photo, role, created_at, password_hash IS NOT NULL AS has_password,
         google_sub IS NOT NULL AS google_sub_set FROM users WHERE id = ?`,
    ).get(id)

  const isOnlineRow = (row) =>
    hub.current?.isOnline(row.id) || (row.last_seen_at != null && Date.now() - Date.parse(row.last_seen_at) < ONLINE_MS)

  const publicJson = (r) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    bio: r.bio,
    photo: r.photo,
    createdAt: r.created_at,
    followers: r.followers,
    following: r.following,
    isFollowing: r.is_following === 1,
    followsYou: r.follows_you === 1,
    online: Boolean(isOnlineRow(r)),
  })

  // Active (not blocked) user as seen by `viewerId`, or null.
  const getPublic = (viewerId, id) => {
    const r = stmt(`${PUBLIC_SELECT} WHERE u.id = ? AND u.status = 'active'`).get(viewerId, viewerId, id)
    return r ? publicJson(r) : null
  }
  const isActiveUser = (id) => stmt("SELECT 1 AS x FROM users WHERE id = ? AND status = 'active'").get(id) !== undefined

  const adminJson = (r) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    photo: r.photo,
    role: r.role,
    status: r.status,
    provider: r.provider,
    createdAt: r.created_at,
    lastSeenAt: r.last_seen_at,
    followers: r.followers,
    following: r.following,
    messagesSent: r.messages_sent,
  })
  const getAdminUser = (id) => {
    const r = stmt(`${ADMIN_SELECT} WHERE u.id = ?`).get(id)
    return r ? adminJson(r) : null
  }

  const messageJson = (m, viewerId) => ({
    id: m.id,
    fromMe: m.from_id === viewerId,
    text: m.deleted_at ? '' : m.body,
    createdAt: m.created_at,
    readAt: m.read_at,
    deleted: m.deleted_at != null,
  })

  const activeAdminCount = () => stmt("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'").get().n

  // True when removing/blocking/demoting this user would leave no active administrator.
  const wouldRemoveLastAdmin = (target) =>
    target.role === 'admin' && target.status === 'active' && activeAdminCount() <= 1

  function removeUser(id) {
    hub.current?.closeUser(id, { event: { type: 'account', status: 'deleted' } })
    stmt('DELETE FROM users WHERE id = ?').run(id)
    lastTouch.delete(id)
  }

  // Activity log: who signed up, signed in or failed to. Never throws (logging must not break a request) and stays small.
  let activityWrites = 0
  const logActivity = (kind, user, details = null) => {
    try {
      stmt('INSERT INTO activity_log (at, kind, user_id, username, details) VALUES (?, ?, ?, ?, ?)').run(
        iso(),
        kind,
        user?.id ?? null,
        user?.username == null ? null : String(user.username).slice(0, 64),
        details ? JSON.stringify(details) : null,
      )
      if (++activityWrites % 200 === 0) {
        stmt('DELETE FROM activity_log WHERE id <= (SELECT MAX(id) FROM activity_log) - 5000').run()
      }
    } catch (err) {
      console.error('Activity log failed:', err.message)
    }
  }

  const logAdmin = (admin, action, target, details = null) =>
    stmt(
      'INSERT INTO admin_log (at, admin_id, admin_username, action, target_id, target_username, details) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(iso(), admin.id, admin.username, action, target?.id ?? null, target?.username ?? null, details ? JSON.stringify(details) : null)

  // ---- request helpers -----------------------------------------------------------------------------------------

  function jsonBody(ctx, { required = true } = {}) {
    if (ctx.raw.length === 0) {
      if (required) throw E.validation({}, 'A JSON object body is required')
      return {}
    }
    let value
    try {
      value = JSON.parse(ctx.raw.toString('utf8'))
    } catch {
      throw E.validation({}, 'The body is not valid JSON')
    }
    if (!isObject(value)) throw E.validation({}, 'The body must be a JSON object')
    return value
  }

  const requireFields = (fields) => {
    if (Object.keys(fields).length) throw E.validation(fields)
  }

  const ok = (body, headers) => ({ status: 200, body, headers })
  const noContent = (headers) => ({ status: 204, headers })

  // ---- handlers ------------------------------------------------------------------------------------------------

  const routes = []
  const route = (method, pattern, options, handler) => {
    const names = []
    const source = pattern.replace(/:(\w+)/g, (_, name) => {
      names.push(name)
      return name === 'username' ? '([^/]+)' : '(\\d{1,15})'
    })
    routes.push({ method, regex: new RegExp(`^${source}$`), names, options, handler })
  }
  const USER = { auth: 'user' }
  const ADMIN = { auth: 'admin' }
  const PUBLIC = { auth: null }

  route('GET', '/api/health', PUBLIC, () => {
    stmt('SELECT 1 AS ok').get()
    return ok({ status: 'ok', time: iso() })
  })

  // -- auth
  route('POST', '/api/auth/register', PUBLIC, async (ctx) => {
    const body = jsonBody(ctx)
    const wait = limiters.registerIp.retryAfter(ctx.ip)
    if (wait) throw E.tooMany(wait)
    limiters.registerIp.hit(ctx.ip)

    const username = normalizeUsername(body.username)
    const fields = {}
    const uErr = usernameError(username)
    if (uErr) fields.username = uErr
    const pErr = passwordError(body.password)
    if (pErr) fields.password = pErr
    let displayName = username
    if (body.displayName !== undefined && body.displayName !== null && body.displayName !== '') {
      const dErr = displayNameError(body.displayName)
      if (dErr) fields.displayName = dErr
      else displayName = body.displayName.trim()
    }
    requireFields(fields)

    const userKey = username
    const userWait = limiters.registerUser.retryAfter(userKey)
    if (userWait) throw E.tooMany(userWait)
    limiters.registerUser.hit(userKey)

    if (stmt('SELECT 1 AS x FROM users WHERE username = ?').get(username)) throw E.usernameTaken()
    const hash = await hashPassword(body.password)
    let userId
    try {
      const now = iso()
      userId = Number(
        stmt('INSERT INTO users (username, display_name, password_hash, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)').run(
          username,
          displayName,
          hash,
          now,
          now,
        ).lastInsertRowid,
      )
    } catch (err) {
      if (/UNIQUE/i.test(String(err?.message))) throw E.usernameTaken()
      throw err
    }
    lastTouch.set(userId, Date.now())
    logActivity('auth.register', { id: userId, username })
    const token = createSession(userId)
    return {
      status: 201,
      body: { user: selfJson(getSelf(userId)) },
      headers: { 'Set-Cookie': sessionCookie(ctx.req, token, SESSION_MS / 1000) },
    }
  })

  route('POST', '/api/auth/login', PUBLIC, async (ctx) => {
    const body = jsonBody(ctx)
    const fields = {}
    if (typeof body.username !== 'string' || body.username === '') fields.username = 'Username is required'
    if (typeof body.password !== 'string' || body.password === '') fields.password = 'Password is required'
    requireFields(fields)

    const username = normalizeUsername(body.username).slice(0, 64)
    const wait = Math.max(limiters.loginIp.retryAfter(ctx.ip), limiters.loginUser.retryAfter(username))
    if (wait) throw E.tooMany(wait)
    // Count the attempt before the (slow, async) password check so parallel requests cannot all slip past the
    // limit; a correct password gives the slot back below.
    limiters.loginIp.hit(ctx.ip)
    limiters.loginUser.hit(username)

    const user = stmt('SELECT id, status, password_hash FROM users WHERE username = ?').get(username)
    let passwordOk = false
    if (user?.password_hash && body.password.length <= 72) passwordOk = await verifyPassword(body.password, user.password_hash)
    else await verifyDummy(body.password.slice(0, 72))
    if (passwordOk) {
      limiters.loginIp.undo(ctx.ip)
      limiters.loginUser.undo(username)
    } else {
      logActivity('auth.login_failed', { username }, { known: Boolean(user) })
      throw E.invalidCredentials()
    }
    if (user.status === 'blocked') {
      logActivity('auth.login_blocked', { id: user.id, username })
      throw E.blocked()
    }
    limiters.loginUser.reset(username)
    touch(user.id, true)
    logActivity('auth.login', { id: user.id, username })
    const token = createSession(user.id)
    return ok({ user: selfJson(getSelf(user.id)) }, { 'Set-Cookie': sessionCookie(ctx.req, token, SESSION_MS / 1000) })
  })

  route('GET', '/api/auth/config', PUBLIC, () => ok({ googleClientId: cfg.googleClientId }))

  // Usernames from the e-mail's local part: [a-z0-9._], 3+ characters, unique by adding digits.
  function googleUsername(email) {
    let base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '').replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '')
    if (base.length < 3) base = (base + 'user').slice(0, 24)
    base = base.slice(0, 20).replace(/\.+$/, '')
    if (base.length < 3) base = 'user'
    const taken = (name) => stmt('SELECT 1 AS x FROM users WHERE username = ?').get(name) !== undefined
    if (!taken(base)) return base
    for (let n = 2; n < 1000; n++) if (!taken(base + n)) return base + n
    return base + Math.floor(Math.random() * 1e9)
  }

  route('POST', '/api/auth/google', PUBLIC, async (ctx) => {
    if (!verifyGoogle) throw E.googleUnavailable()
    const body = jsonBody(ctx)
    if (typeof body.credential !== 'string' || body.credential === '') throw E.validation({ credential: 'Credential is required' })
    const wait = limiters.loginIp.retryAfter(ctx.ip)
    if (wait) throw E.tooMany(wait)
    limiters.loginIp.hit(ctx.ip) // reserved before awaiting; given back unless the token is invalid
    let claims
    try {
      claims = await verifyGoogle(body.credential)
    } catch (err) {
      if (err instanceof GoogleTokenError) throw E.googleInvalid()
      limiters.loginIp.undo(ctx.ip)
      if (err instanceof GoogleKeysError) console.error('Google keys unavailable:', err.message)
      throw err instanceof GoogleKeysError ? new HttpError(500, 'server_error', 'Google sign-in is temporarily unavailable') : err
    }
    limiters.loginIp.undo(ctx.ip)
    let user = stmt('SELECT id, status FROM users WHERE google_sub = ?').get(claims.sub)
    let created = false
    if (user && user.status === 'blocked') throw E.blocked()
    if (!user) {
      let name = [...stripControl(claims.name).trim()].slice(0, 40).join('').trim()
      for (let attempt = 0; attempt < 5 && !user; attempt++) {
        const username = googleUsername(claims.email)
        const now = iso()
        try {
          const id = Number(
            stmt(
              'INSERT INTO users (username, display_name, password_hash, created_at, last_seen_at, email, google_sub) VALUES (?, ?, NULL, ?, ?, ?, ?)',
            ).run(username, name || username, now, now, claims.email, claims.sub).lastInsertRowid,
          )
          user = { id }
          created = true
        } catch (err) {
          if (!/UNIQUE/i.test(String(err?.message))) throw err
          user = stmt('SELECT id, status FROM users WHERE google_sub = ?').get(claims.sub) ?? null // lost a race with ourselves
          if (user?.status === 'blocked') throw E.blocked()
        }
      }
      if (!user) throw new HttpError(500, 'server_error', 'Could not create the account')
    }
    touch(user.id, true)
    logActivity(created ? 'auth.register' : 'auth.login', { id: user.id, username: getSelf(user.id).username }, { google: true })
    const token = createSession(user.id)
    return ok({ user: selfJson(getSelf(user.id)), created }, { 'Set-Cookie': sessionCookie(ctx.req, token, SESSION_MS / 1000) })
  })

  route('POST', '/api/auth/logout', PUBLIC, (ctx) => {
    const auth = authenticate(ctx.req)
    if (auth) {
      logActivity('auth.logout', { id: auth.user.id, username: auth.user.username })
      stmt('DELETE FROM sessions WHERE token_hash = ?').run(auth.sessionHash)
      hub.current?.closeSession(auth.sessionHash)
    }
    return noContent({ 'Set-Cookie': sessionCookie(ctx.req, '', 0) })
  })

  route('GET', '/api/auth/me', USER, (ctx) => ok({ user: selfJson(getSelf(ctx.user.id)) }))

  // -- own account
  route('PATCH', '/api/me', { auth: 'user', limit: PROFILE_LIMIT }, (ctx) => {
    const body = jsonBody(ctx)
    const fields = {}
    const set = {}
    if ('displayName' in body) {
      const err = displayNameError(body.displayName)
      if (err) fields.displayName = err
      else set.display_name = body.displayName.trim()
    }
    if ('bio' in body) {
      const err = bioError(body.bio)
      if (err) fields.bio = err
      else set.bio = body.bio.trim()
    }
    if ('photo' in body) {
      const err = photoError(body.photo)
      if (err) fields.photo = err
      else set.photo = body.photo
    }
    requireFields(fields)
    const keys = Object.keys(set)
    if (keys.length) {
      stmt(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => set[k]), ctx.user.id)
    }
    return ok({ user: selfJson(getSelf(ctx.user.id)) })
  })

  // Passwordless (Google) accounts confirm by typing their username instead.
  const checkOwnPassword = async (ctx, password) => {
    const key = `u${ctx.user.id}`
    const wait = limiters.password.retryAfter(key)
    if (wait) throw E.tooMany(wait)
    limiters.password.hit(key) // reserve the slot before awaiting (see login); reset below on success
    const row = stmt('SELECT password_hash FROM users WHERE id = ?').get(ctx.user.id)
    const good =
      typeof password === 'string' && password.length <= 72 && row.password_hash !== null && (await verifyPassword(password, row.password_hash))
    if (!good) throw E.invalidCredentials()
    limiters.password.reset(key)
  }

  route('PUT', '/api/me/password', USER, async (ctx) => {
    const body = jsonBody(ctx)
    const fields = {}
    const hasPassword = stmt('SELECT password_hash IS NOT NULL AS p FROM users WHERE id = ?').get(ctx.user.id).p === 1
    // An account without a password (Google sign-in) sets its first one without "current".
    if (hasPassword && (typeof body.current !== 'string' || body.current === '')) fields.current = 'Current password is required'
    const nErr = passwordError(body.next)
    if (nErr) fields.next = nErr
    requireFields(fields)
    if (hasPassword) await checkOwnPassword(ctx, body.current)
    const hash = await hashPassword(body.next)
    stmt('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, ctx.user.id)
    endSessions(ctx.user.id, ctx.sessionHash)
    logActivity('auth.password_change', ctx.user)
    return noContent()
  })

  route('DELETE', '/api/me', USER, async (ctx) => {
    const body = jsonBody(ctx)
    const hasPassword = stmt('SELECT password_hash IS NOT NULL AS p FROM users WHERE id = ?').get(ctx.user.id).p === 1
    if (hasPassword) {
      if (typeof body.password !== 'string' || body.password === '') throw E.validation({ password: 'Password is required' })
      await checkOwnPassword(ctx, body.password)
    } else if (typeof body.confirm !== 'string' || body.confirm.toLowerCase() !== ctx.user.username) {
      throw E.validation({ confirm: 'Type your username to confirm' })
    }
    if (wouldRemoveLastAdmin(ctx.user)) throw E.lastAdmin()
    const id = ctx.user.id
    transaction(db, () => removeUser(id))
    logActivity('auth.delete_self', { id, username: ctx.user.username })
    return noContent({ 'Set-Cookie': sessionCookie(ctx.req, '', 0) })
  })

  route('GET', '/api/me/state', USER, (ctx) => {
    const row = stmt('SELECT state_json, state_updated_at FROM users WHERE id = ?').get(ctx.user.id)
    let state = null
    if (row.state_json) {
      try {
        state = JSON.parse(row.state_json)
      } catch {
        state = null
      }
    }
    return ok({ state, updatedAt: row.state_updated_at })
  })

  route('PUT', '/api/me/state', { auth: 'user', limit: STATE_LIMIT }, (ctx) => {
    const body = jsonBody(ctx)
    if (!isObject(body.state)) throw E.validation({ state: 'State must be a JSON object' })
    const json = JSON.stringify(body.state)
    if (Buffer.byteLength(json) > STATE_MAX_BYTES) throw E.tooLarge()
    const updatedAt = iso()
    stmt('UPDATE users SET state_json = ?, state_updated_at = ? WHERE id = ?').run(json, updatedAt, ctx.user.id)
    return ok({ updatedAt })
  })

  const followerCount = (id) =>
    stmt(
      "SELECT COUNT(*) AS n FROM follows f JOIN users x ON x.id = f.follower_id WHERE f.followee_id = ? AND x.status = 'active'",
    ).get(id).n
  const followingCount = (id) =>
    stmt(
      "SELECT COUNT(*) AS n FROM follows f JOIN users x ON x.id = f.followee_id WHERE f.follower_id = ? AND x.status = 'active'",
    ).get(id).n

  route('GET', '/api/me/counters', USER, (ctx) => {
    const unread = stmt(
      `SELECT COUNT(*) AS n FROM messages m JOIN users x ON x.id = m.from_id
       WHERE m.to_id = ? AND m.read_at IS NULL AND m.deleted_at IS NULL AND x.status = 'active'`,
    ).get(ctx.user.id).n
    return ok({ unreadMessages: unread, followers: followerCount(ctx.user.id), following: followingCount(ctx.user.id) })
  })

  // -- people and following
  route('GET', '/api/users', USER, (ctx) => {
    const { limit, offset } = paging(ctx.query)
    const q = (ctx.query.get('q') ?? '').trim().toLowerCase().slice(0, 100)
    let where = "u.status = 'active' AND u.id <> ?"
    const whereParams = [ctx.user.id]
    let order = 'u.id DESC'
    const orderParams = []
    if (q) {
      where += ' AND (instr(u.username, ?) > 0 OR instr(ulower(u.display_name), ?) > 0)'
      whereParams.push(q, q)
      order = '(instr(u.username, ?) = 1 OR instr(ulower(u.display_name), ?) = 1) DESC, u.id DESC'
      orderParams.push(q, q)
    }
    const total = stmt(`SELECT COUNT(*) AS n FROM users u WHERE ${where}`).get(...whereParams).n
    const rows = stmt(`${PUBLIC_SELECT} WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?`).all(
      ctx.user.id,
      ctx.user.id,
      ...whereParams,
      ...orderParams,
      limit,
      offset,
    )
    return ok({ users: rows.map(publicJson), total })
  })

  route('GET', '/api/users/by-username/:username', USER, (ctx) => {
    let name
    try {
      name = normalizeUsername(decodeURIComponent(ctx.params.username))
    } catch {
      throw E.notFound()
    }
    const row = stmt("SELECT id FROM users WHERE username = ? AND status = 'active'").get(name)
    const user = row ? getPublic(ctx.user.id, row.id) : null
    if (!user) throw E.notFound()
    return ok({ user })
  })

  route('POST', '/api/users/:id/follow', USER, (ctx) => {
    const target = Number(ctx.params.id)
    if (target === ctx.user.id) throw E.selfAction()
    if (!isActiveUser(target)) throw E.notFound()
    const r = stmt('INSERT OR IGNORE INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)').run(ctx.user.id, target, iso())
    if (r.changes > 0) hub.current?.send(target, { type: 'follow', user: getPublic(target, ctx.user.id) })
    return noContent()
  })

  route('DELETE', '/api/users/:id/follow', USER, (ctx) => {
    const target = Number(ctx.params.id)
    if (target === ctx.user.id) throw E.selfAction()
    const r = stmt('DELETE FROM follows WHERE follower_id = ? AND followee_id = ?').run(ctx.user.id, target)
    if (r.changes > 0) hub.current?.send(target, { type: 'unfollow', userId: ctx.user.id })
    return noContent()
  })

  const followList = (ctx, userId, direction) => {
    const { limit, offset } = paging(ctx.query)
    const [joinOn, whereCol] = direction === 'followers' ? ['f.follower_id', 'f.followee_id'] : ['f.followee_id', 'f.follower_id']
    const total = stmt(
      `SELECT COUNT(*) AS n FROM follows f JOIN users u ON u.id = ${joinOn} WHERE ${whereCol} = ? AND u.status = 'active'`,
    ).get(userId).n
    const rows = stmt(
      `${PUBLIC_SELECT} JOIN follows f ON ${joinOn} = u.id WHERE ${whereCol} = ? AND u.status = 'active'
       ORDER BY f.rowid DESC LIMIT ? OFFSET ?`,
    ).all(ctx.user.id, ctx.user.id, userId, limit, offset)
    return ok({ users: rows.map(publicJson), total })
  }
  route('GET', '/api/me/followers', USER, (ctx) => followList(ctx, ctx.user.id, 'followers'))
  route('GET', '/api/me/following', USER, (ctx) => followList(ctx, ctx.user.id, 'following'))
  route('DELETE', '/api/me/followers/:id', USER, (ctx) => {
    stmt('DELETE FROM follows WHERE follower_id = ? AND followee_id = ?').run(Number(ctx.params.id), ctx.user.id)
    return noContent()
  })
  for (const direction of ['followers', 'following']) {
    route('GET', `/api/users/:id/${direction}`, USER, (ctx) => {
      const id = Number(ctx.params.id)
      if (!isActiveUser(id)) throw E.notFound()
      return followList(ctx, id, direction)
    })
  }

  // -- chat
  const chatPeer = (ctx) => {
    const peerId = Number(ctx.params.userId)
    if (peerId === ctx.user.id) throw E.selfAction()
    if (!isActiveUser(peerId)) throw E.notFound()
    return peerId
  }

  const markRead = (me, peerId) => {
    const r = stmt(
      'UPDATE messages SET read_at = ? WHERE from_id = ? AND to_id = ? AND read_at IS NULL AND deleted_at IS NULL',
    ).run(iso(), peerId, me)
    if (r.changes > 0) hub.current?.send(peerId, { type: 'read', chatUserId: me })
  }

  route('GET', '/api/chats', USER, (ctx) => {
    const me = ctx.user.id
    const rows = stmt(
      `SELECT m.id, m.from_id, m.to_id, m.body, m.created_at, m.read_at, m.deleted_at, c.peer,
         (SELECT COUNT(*) FROM messages x WHERE x.from_id = c.peer AND x.to_id = ? AND x.read_at IS NULL AND x.deleted_at IS NULL) AS unread
       FROM (SELECT CASE WHEN from_id = ? THEN to_id ELSE from_id END AS peer, MAX(id) AS last_id
             FROM messages WHERE from_id = ? OR to_id = ? GROUP BY peer) c
       JOIN messages m ON m.id = c.last_id
       JOIN users u ON u.id = c.peer AND u.status = 'active'
       ORDER BY m.id DESC LIMIT 200`,
    ).all(me, me, me, me)
    const chats = rows.map((r) => ({ user: getPublic(me, r.peer), lastMessage: messageJson(r, me), unread: r.unread }))
    return ok({ chats })
  })

  route('GET', '/api/chats/:userId/messages', USER, (ctx) => {
    const me = ctx.user.id
    const peerId = chatPeer(ctx)
    const limit = clampInt(ctx.query.get('limit'), { name: 'limit', def: 30, min: 1, max: 50 })
    const before = clampInt(ctx.query.get('before'), { name: 'before', def: Number.MAX_SAFE_INTEGER, min: 1, max: Number.MAX_SAFE_INTEGER })
    const rows = stmt(
      `SELECT id, from_id, body, created_at, read_at, deleted_at FROM messages
       WHERE ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)) AND id < ?
       ORDER BY id DESC LIMIT ?`,
    ).all(me, peerId, peerId, me, before, limit + 1)
    const hasMore = rows.length > limit
    const page = rows.slice(0, limit).reverse()
    markRead(me, peerId)
    // Reflect the read marks we just made in what we return.
    const readNow = iso()
    return ok({
      messages: page.map((m) => messageJson(m.from_id === peerId && !m.read_at && !m.deleted_at ? { ...m, read_at: readNow } : m, me)),
      hasMore,
    })
  })

  route('POST', '/api/chats/:userId/messages', USER, (ctx) => {
    const me = ctx.user.id
    const peerId = chatPeer(ctx)
    const body = jsonBody(ctx)
    const tErr = messageError(body.text)
    if (tErr) throw E.validation({ text: tErr })
    const wait = limiters.messages.retryAfter(`u${me}`)
    if (wait) throw E.tooMany(wait)
    limiters.messages.hit(`u${me}`)
    const text = body.text.trim()
    const id = Number(
      stmt('INSERT INTO messages (from_id, to_id, body, created_at) VALUES (?, ?, ?, ?)').run(me, peerId, text, iso()).lastInsertRowid,
    )
    const row = stmt('SELECT id, from_id, body, created_at, read_at, deleted_at FROM messages WHERE id = ?').get(id)
    hub.current?.send(peerId, { type: 'message', chatUserId: me, message: messageJson(row, peerId) })
    hub.current?.send(me, { type: 'message', chatUserId: peerId, message: messageJson(row, me) })
    return { status: 201, body: { message: messageJson(row, me) } }
  })

  route('POST', '/api/chats/:userId/read', USER, (ctx) => {
    markRead(ctx.user.id, chatPeer(ctx))
    return noContent()
  })

  route('DELETE', '/api/messages/:id', USER, (ctx) => {
    const id = Number(ctx.params.id)
    const m = stmt('SELECT id, from_id, to_id, deleted_at FROM messages WHERE id = ?').get(id)
    if (!m || m.from_id !== ctx.user.id) throw E.notFound()
    if (!m.deleted_at) {
      stmt("UPDATE messages SET deleted_at = ?, body = '' WHERE id = ?").run(iso(), id)
      hub.current?.send(m.to_id, { type: 'message_deleted', chatUserId: m.from_id, id })
      hub.current?.send(m.from_id, { type: 'message_deleted', chatUserId: m.to_id, id })
    }
    return noContent()
  })

  // -- admin
  route('GET', '/api/admin/stats', ADMIN, () => {
    const now = Date.now()
    const todayStart = `${iso(now).slice(0, 10)}T00:00:00.000Z`
    const scalar = (sql, ...p) => stmt(sql).get(...p).n
    const days = utcDays(30, now)
    const since = `${days[0]}T00:00:00.000Z`
    const perDay = (table) => {
      const byDay = new Map(
        stmt(`SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS n FROM ${table} WHERE created_at >= ? GROUP BY d`)
          .all(since)
          .map((r) => [r.d, r.n]),
      )
      return days.map((date) => ({ date, count: byDay.get(date) ?? 0 }))
    }

    const onlineIds = new Set(
      stmt("SELECT id FROM users WHERE status = 'active' AND last_seen_at >= ?")
        .all(iso(now - ONLINE_MS))
        .map((r) => r.id),
    )
    for (const id of hub.current?.onlineUserIds() ?? []) onlineIds.add(id)

    const totals = {
      users: scalar('SELECT COUNT(*) AS n FROM users'),
      admins: scalar("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'"),
      blocked: scalar("SELECT COUNT(*) AS n FROM users WHERE status = 'blocked'"),
      newToday: scalar('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', todayStart),
      new7d: scalar('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', iso(now - 7 * 86400000)),
      active24h: scalar('SELECT COUNT(*) AS n FROM users WHERE last_seen_at >= ?', iso(now - 86400000)),
      active7d: scalar('SELECT COUNT(*) AS n FROM users WHERE last_seen_at >= ?', iso(now - 7 * 86400000)),
      online: onlineIds.size,
      follows: scalar('SELECT COUNT(*) AS n FROM follows'),
      messages: scalar('SELECT COUNT(*) AS n FROM messages'),
      messagesToday: scalar('SELECT COUNT(*) AS n FROM messages WHERE created_at >= ?', todayStart),
      likes: 0,
      saved: 0,
      boards: 0,
      comments: 0,
    }
    const likedMap = new Map()
    const savedMap = new Map()
    let engaged = 0
    for (const row of stmt('SELECT id, state_json FROM users WHERE state_json IS NOT NULL').iterate()) {
      const c = countState(row.state_json)
      if (c.likes + c.saved + c.boards + c.comments > 0) engaged += 1
      tallyImages(row.state_json, likedMap, savedMap)
      totals.likes += c.likes
      totals.saved += c.saved
      totals.boards += c.boards
      totals.comments += c.comments
    }

    const topUsers = stmt(
      `SELECT u.id, u.username, u.display_name, u.photo,
         (SELECT COUNT(*) FROM follows f JOIN users x ON x.id = f.follower_id WHERE f.followee_id = u.id AND x.status = 'active') AS followers
       FROM users u WHERE u.status = 'active' AND followers > 0 ORDER BY followers DESC, u.username LIMIT 5`,
    )
      .all()
      .map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, photo: r.photo, followers: r.followers }))

    const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }))
    for (const r of stmt('SELECT CAST(substr(created_at, 12, 2) AS INTEGER) AS h, COUNT(*) AS n FROM messages GROUP BY h').all()) {
      if (r.h >= 0 && r.h < 24) hours[r.h].count = r.n
    }
    let dbBytes = null
    try {
      if (cfg.dbPath && cfg.dbPath !== ':memory:') dbBytes = fs.statSync(cfg.dbPath).size
    } catch {
      dbBytes = null
    }

    return ok({
      generatedAt: iso(now),
      totals,
      registrationsByDay: perDay('users'),
      messagesByDay: perDay('messages'),
      topUsers,
      topLiked: topOf(likedMap),
      topSaved: topOf(savedMap),
      engagedUsers: engaged,
      providers: {
        password: scalar("SELECT COUNT(*) AS n FROM users WHERE google_sub IS NULL"),
        google: scalar('SELECT COUNT(*) AS n FROM users WHERE google_sub IS NOT NULL'),
      },
      messagesByHour: hours,
      system: { uptimeSeconds: Math.round(process.uptime()), dbBytes, node: process.version },
    })
  })

  route('GET', '/api/admin/users', ADMIN, (ctx) => {
    const { limit, offset } = paging(ctx.query)
    const q = (ctx.query.get('q') ?? '').trim().toLowerCase().slice(0, 100)
    const status = ctx.query.get('status')
    const role = ctx.query.get('role')
    const sort = ctx.query.get('sort') ?? 'newest'
    const fields = {}
    if (status !== null && status !== '' && !['active', 'blocked'].includes(status)) fields.status = 'status must be active or blocked'
    if (role !== null && role !== '' && !['user', 'admin'].includes(role)) fields.role = 'role must be user or admin'
    const orders = {
      newest: 'u.created_at DESC, u.id DESC',
      oldest: 'u.created_at ASC, u.id ASC',
      name: 'ulower(u.display_name) ASC, u.username ASC',
      seen: 'u.last_seen_at IS NULL, u.last_seen_at DESC, u.id DESC',
      followers: 'followers DESC, u.id DESC',
    }
    if (!Object.hasOwn(orders, sort)) fields.sort = 'sort must be newest, oldest, name, seen or followers'
    requireFields(fields)
    const where = []
    const params = []
    if (q) {
      where.push('(instr(u.username, ?) > 0 OR instr(ulower(u.display_name), ?) > 0)')
      params.push(q, q)
    }
    if (status) {
      where.push('u.status = ?')
      params.push(status)
    }
    if (role) {
      where.push('u.role = ?')
      params.push(role)
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = stmt(`SELECT COUNT(*) AS n FROM users u ${clause}`).get(...params).n
    const rows = stmt(`${ADMIN_SELECT} ${clause} ORDER BY ${orders[sort]} LIMIT ? OFFSET ?`).all(...params, limit, offset)
    return ok({ users: rows.map(adminJson), total })
  })

  const adminTarget = (ctx) => {
    const id = Number(ctx.params.id)
    if (id === ctx.user.id) throw E.selfAction()
    const target = stmt('SELECT id, username, role, status FROM users WHERE id = ?').get(id)
    if (!target) throw E.notFound()
    return target
  }

  route('PATCH', '/api/admin/users/:id', ADMIN, (ctx) => {
    const body = jsonBody(ctx)
    const target = adminTarget(ctx)
    const fields = {}
    if ('status' in body && !['active', 'blocked'].includes(body.status)) fields.status = 'status must be active or blocked'
    if ('role' in body && !['user', 'admin'].includes(body.role)) fields.role = 'role must be user or admin'
    if (!('status' in body) && !('role' in body)) fields.status = 'Send status and/or role'
    requireFields(fields)

    const blocking = body.status === 'blocked' && target.status !== 'blocked'
    const demoting = body.role === 'user' && target.role !== 'user'
    if ((blocking || demoting) && wouldRemoveLastAdmin(target)) throw E.lastAdmin()

    transaction(db, () => {
      if (body.status && body.status !== target.status) {
        stmt('UPDATE users SET status = ? WHERE id = ?').run(body.status, target.id)
        logAdmin(ctx.user, body.status === 'blocked' ? 'user.block' : 'user.unblock', target)
      }
      if (body.role && body.role !== target.role) {
        stmt('UPDATE users SET role = ? WHERE id = ?').run(body.role, target.id)
        logAdmin(ctx.user, 'user.role', target, { from: target.role, to: body.role })
      }
    })
    if (blocking) endSessions(target.id, null, { type: 'account', status: 'blocked' })
    return ok({ user: getAdminUser(target.id) })
  })

  route('POST', '/api/admin/users/:id/password', ADMIN, async (ctx) => {
    const body = jsonBody(ctx)
    const target = adminTarget(ctx)
    const err = passwordError(body.password)
    if (err) throw E.validation({ password: err })
    const hash = await hashPassword(body.password)
    transaction(db, () => {
      stmt('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, target.id)
      logAdmin(ctx.user, 'user.password_reset', target)
    })
    endSessions(target.id)
    return noContent()
  })

  route('DELETE', '/api/admin/users/:id', ADMIN, (ctx) => {
    const target = adminTarget(ctx)
    if (wouldRemoveLastAdmin(target)) throw E.lastAdmin()
    transaction(db, () => {
      logAdmin(ctx.user, 'user.delete', target)
      removeUser(target.id)
    })
    return noContent()
  })

  // Everything in one list: admin actions and the activity log, newest first.
  const ACTIVITY_GROUPS = {
    all: null,
    auth: ["'auth.login'", "'auth.logout'", "'auth.register'", "'auth.password_change'", "'auth.delete_self'"],
    failed: ["'auth.login_failed'", "'auth.login_blocked'"],
    admin: ["'user.block'", "'user.unblock'", "'user.role'", "'user.password_reset'", "'user.delete'"],
  }
  route('GET', '/api/admin/activity', ADMIN, (ctx) => {
    const { limit, offset } = paging(ctx.query)
    const group = ctx.query.get('group') ?? 'all'
    if (!Object.hasOwn(ACTIVITY_GROUPS, group)) throw E.validation({ group: 'group must be all, auth, failed or admin' })
    const kinds = ACTIVITY_GROUPS[group]
    const where = kinds ? `WHERE kind IN (${kinds.join(',')})` : ''
    const union = `
      SELECT 'a' || id AS id, at, action AS kind, admin_id AS user_id, admin_username AS username,
             target_id, target_username, details FROM admin_log
      UNION ALL
      SELECT 'e' || id, at, kind, user_id, username, NULL, NULL, details FROM activity_log`
    const total = stmt(`SELECT COUNT(*) AS n FROM (${union}) ${where}`).get().n
    const rows = stmt(`SELECT * FROM (${union}) ${where} ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`).all(limit, offset)
    return ok({
      total,
      entries: rows.map((r) => {
        let details = null
        try {
          details = r.details ? JSON.parse(r.details) : null
        } catch {
          details = null
        }
        return {
          id: r.id,
          at: r.at,
          kind: r.kind,
          user: r.username == null ? null : { id: r.user_id, username: r.username },
          target: r.target_username == null ? null : { id: r.target_id, username: r.target_username },
          details,
        }
      }),
    })
  })

  route('GET', '/api/admin/log', ADMIN, (ctx) => {
    const limit = clampInt(ctx.query.get('limit'), { name: 'limit', def: 50, min: 1, max: 200 })
    const rows = stmt('SELECT * FROM admin_log ORDER BY id DESC LIMIT ?').all(limit)
    return ok({
      entries: rows.map((r) => {
        let details = null
        try {
          details = r.details ? JSON.parse(r.details) : null
        } catch {
          details = null
        }
        return {
          id: r.id,
          at: r.at,
          admin: { id: r.admin_id, username: r.admin_username },
          action: r.action,
          target: r.target_id == null ? null : { id: r.target_id, username: r.target_username },
          details,
        }
      }),
    })
  })

  // ---- dispatch ------------------------------------------------------------------------------------------------

  const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

  function securityHeaders(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'same-origin')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Content-Security-Policy', baseCsp)
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader('Cross-Origin-Opener-Policy', google ? 'same-origin-allow-popups' : 'same-origin')
    if (isSecure(req)) res.setHeader('Strict-Transport-Security', 'max-age=15552000')
  }

  async function handleApi(req, res, url) {
    const match = routes
      .filter((r) => r.method === req.method)
      .map((r) => ({ r, m: r.regex.exec(url.pathname) }))
      .find((x) => x.m)
    if (!match) throw E.notFound()
    const { r, m } = match
    const params = {}
    r.names.forEach((n, i) => (params[n] = m[i + 1]))
    const ctx = { req, res, url, query: url.searchParams, params, ip: clientIp(req), user: null, sessionHash: null, raw: Buffer.alloc(0) }

    if (MUTATING.has(req.method)) {
      if (!originAllowed(req)) throw E.forbidden('Cross-site request refused')
      ctx.raw = await readBody(req, res, r.options.limit ?? BODY_LIMIT)
      if (ctx.raw.length > 0 && !/^application\/json\s*(;|$)/i.test(String(req.headers['content-type'] ?? ''))) {
        throw E.validation({}, 'Content-Type must be application/json')
      }
    }
    if (r.options.auth) {
      const auth = authenticate(req)
      if (!auth) throw E.unauthorized()
      if (auth.user.status !== 'active') throw E.blocked()
      if (r.options.auth === 'admin' && auth.user.role !== 'admin') throw E.forbidden('Administrators only')
      ctx.user = auth.user
      ctx.sessionHash = auth.sessionHash
      touch(auth.user.id)
    }
    const result = await r.handler(ctx)
    sendJson(res, result.status ?? 200, result.body, result.headers)
  }

  async function handler(req, res) {
    securityHeaders(req, res)
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        res.setHeader('Cache-Control', 'no-store')
        await handleApi(req, res, url)
      } else if (url.pathname === '/ws') {
        throw E.notFound()
      } else {
        await serveStatic(req, res, url.pathname)
      }
    } catch (err) {
      if (res.headersSent) {
        res.destroy()
        return
      }
      if (err instanceof HttpError) {
        const headers = { ...err.headers }
        if (err.closeConnection) {
          headers.Connection = 'close'
          res.once('finish', () => req.destroy())
        }
        sendJson(res, err.status, errorBody(err), headers)
      } else if (err instanceof TypeError && /Invalid URL/.test(err.message)) {
        sendJson(res, 400, errorBody(E.validation({}, 'Bad request')))
      } else {
        console.error('Unhandled error:', err?.stack ?? err)
        sendJson(res, 500, { error: { code: 'server_error', message: 'Something went wrong' } })
      }
    }
  }

  function sweep() {
    for (const l of Object.values(limiters)) l.sweep()
    stmt('DELETE FROM sessions WHERE expires_at <= ?').run(iso())
  }

  return { handler, authenticate, sessionValid, clientIp, originAllowed, touch, hub, sweep }
}

// ---- start / stop --------------------------------------------------------------------------------------------------

export async function startServer(options = {}) {
  const cfg = resolveConfig(options)
  const db = openDatabase(cfg.dbPath)
  const app = createApp(cfg, db)
  app.sweep()

  if (cfg.adminUsername && cfg.adminPassword && !hasAdmin(db)) {
    try {
      const result = await ensureAdmin(db, cfg.adminUsername, cfg.adminPassword)
      console.log(`Administrator "${cfg.adminUsername.toLowerCase()}" ${result} from ADMIN_USERNAME/ADMIN_PASSWORD.`)
    } catch (err) {
      console.error(`ADMIN_USERNAME/ADMIN_PASSWORD ignored: ${err.message}`)
    }
  }

  const server = http.createServer(app.handler)
  server.headersTimeout = 15_000
  server.requestTimeout = 30_000
  server.keepAliveTimeout = 5_000
  server.maxHeadersCount = 100
  app.hub.current = createHub({
    server,
    authenticate: app.authenticate,
    sessionValid: app.sessionValid,
    clientIp: app.clientIp,
    sessionCheckMs: cfg.wsSessionCheckMs,
    originAllowed: app.originAllowed,
    onSeen: (userId) => app.touch(userId),
  })
  const timer = setInterval(() => {
    try {
      app.sweep()
    } catch (err) {
      console.error('Cleanup failed:', err.message)
    }
  }, 60 * 60 * 1000)
  timer.unref()

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(cfg.port, cfg.host, resolve)
  })
  const port = server.address().port

  let closing = null
  const close = () => {
    closing ??= (async () => {
      clearInterval(timer)
      app.hub.current.closeAll()
      await new Promise((resolve) => {
        const force = setTimeout(() => {
          app.hub.current.forceCloseAll()
          server.closeAllConnections()
        }, 3000)
        force.unref()
        server.close(() => {
          clearTimeout(force)
          resolve()
        })
        server.closeIdleConnections()
      })
      try {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
      } catch {
        /* ignore */
      }
      db.close()
    })()
    return closing
  }

  return { server, port, url: `http://127.0.0.1:${port}`, cfg, db, close, app }
}
