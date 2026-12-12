// Shared helpers for the server tests (kept outside server/test/ so the runner does not treat it as a test file).
import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import { WebSocket } from 'ws'
import { startServer } from './app.js'
import { ensureAdmin } from './admin-tools.js'

export const PASSWORD = 'correct horse 9'

// A real server on a random port with its own temporary database.
export async function startTestServer(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stylehub-test-'))
  const dbPath = path.join(dir, 'test.db')
  const server = await startServer({
    port: 0,
    host: '127.0.0.1',
    dbPath,
    distDir: path.join(dir, 'no-dist'),
    ...options,
    limits: { loginIp: 1000, loginUser: 1000, registerIp: 1000, registerUser: 1000, password: 1000, ...options.limits },
  })
  const origClose = server.close
  server.dir = dir
  server.close = async () => {
    await origClose()
    fs.rmSync(dir, { recursive: true, force: true })
  }
  server.client = () => new Client(server.url)
  let n = 0
  // Registers a new user and returns its logged-in client.
  server.user = async (name = `user${++n}`, extra = {}) => {
    const c = new Client(server.url)
    const res = await c.post('/api/auth/register', { username: name, password: PASSWORD, ...extra })
    if (res.status !== 201) throw new Error(`register ${name} failed: ${res.status} ${res.text}`)
    c.me = res.json.user
    return c
  }
  server.admin = async (name = 'root') => {
    await ensureAdmin(server.db, name, PASSWORD)
    const c = new Client(server.url)
    const res = await c.post('/api/auth/login', { username: name, password: PASSWORD })
    if (res.status !== 200) throw new Error(`admin login failed: ${res.status} ${res.text}`)
    c.me = res.json.user
    return c
  }
  return server
}

// A tiny HTTP client with a cookie jar. Sends a matching Origin on mutating requests unless told otherwise.
export class Client {
  constructor(base) {
    this.base = base
    this.cookie = null
    this.me = null
  }

  async request(method, url, body, { headers = {}, origin = true, raw } = {}) {
    const h = { ...headers }
    if (this.cookie) h.Cookie = this.cookie
    if (origin && !h.Origin) h.Origin = this.base
    let payload
    if (raw !== undefined) payload = raw
    else if (body !== undefined) {
      payload = JSON.stringify(body)
      h['Content-Type'] ??= 'application/json'
    }
    const res = await fetch(this.base + url, { method, headers: h, body: payload })
    const text = await res.text()
    let json = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      /* not JSON */
    }
    const setCookies = res.headers.getSetCookie()
    for (const c of setCookies) {
      const pair = c.split(';')[0]
      if (pair.startsWith('sh_session=')) this.cookie = pair === 'sh_session=' ? null : pair
    }
    return { status: res.status, headers: res.headers, setCookies, text, json }
  }

  get = (url, opts) => this.request('GET', url, undefined, opts)
  post = (url, body, opts) => this.request('POST', url, body, opts)
  put = (url, body, opts) => this.request('PUT', url, body, opts)
  patch = (url, body, opts) => this.request('PATCH', url, body, opts)
  del = (url, body, opts) => this.request('DELETE', url, body, opts)

  // Opens /ws with this client's cookie.
  async socket(extraHeaders = {}) {
    return openSocket(this.base, this.cookie, extraHeaders)
  }
}

export function openSocket(base, cookie, headers = {}) {
  const url = base.replace(/^http/, 'ws') + '/ws'
  const ws = new WebSocket(url, { headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers } })
  const frames = []
  const waiters = []
  let closed = null
  ws.on('message', (data) => {
    const text = data.toString()
    let value = text
    try {
      value = JSON.parse(text)
    } catch {
      /* plain text such as "pong" */
    }
    const i = waiters.findIndex((w) => w.test(value))
    if (i >= 0) waiters.splice(i, 1)[0].resolve(value)
    else frames.push(value)
  })
  const closePromise = new Promise((resolve) =>
    ws.on('close', (code) => {
      closed = code
      resolve(code)
    }),
  )
  ws.on('error', () => {})
  const opened = new Promise((resolve, reject) => {
    ws.once('open', resolve)
    ws.once('close', resolve) // 4401 style closes still complete the handshake; "open" fires first
    ws.once('unexpected-response', (_req, res) => reject(new Error(`handshake refused: ${res.statusCode}`)))
  })
  return {
    ws,
    opened,
    closed: closePromise,
    get closeCode() {
      return closed
    },
    // Waits for the next frame accepted by `test` (frames that arrived earlier count too).
    next(test = () => true, timeoutMs = 3000) {
      const i = frames.findIndex(test)
      if (i >= 0) return Promise.resolve(frames.splice(i, 1)[0])
      return new Promise((resolve, reject) => {
        const waiter = { test, resolve: (v) => (clearTimeout(timer), resolve(v)) }
        const timer = setTimeout(() => {
          waiters.splice(waiters.indexOf(waiter), 1)
          reject(new Error('timed out waiting for a WebSocket frame'))
        }, timeoutMs)
        waiters.push(waiter)
      })
    },
    // Resolves true when nothing matching arrives within `ms`.
    async quiet(test = () => true, ms = 250) {
      try {
        await this.next(test, ms)
        return false
      } catch {
        return true
      }
    },
    close: () => ws.close(),
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Smallest "images": the first bytes are what the server checks.
export const PHOTO_JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0]).toString('base64')
export const PHOTO_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
export const PHOTO_WEBP = 'data:image/webp;base64,' + Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x1a, 0, 0, 0]), Buffer.from('WEBPVP8 ')]).toString('base64')
