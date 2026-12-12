import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { startTestServer, PASSWORD } from '../test-helpers.js'
import { migrate } from '../db.js'

const CLIENT_ID = 'test-client.apps.googleusercontent.com'
const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwkOf = (key, kid) => ({ ...key.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' })

// Builds a signed ID token; every claim can be overridden (undefined removes it).
function token(overrides = {}, { kid = 'key1', key = privateKey, alg = 'RS256' } = {}) {
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: 'sub-1',
    email: 'Fotima.R@example.com',
    email_verified: true,
    name: 'Fotima R',
    iat: now - 5,
    exp: now + 3600,
    ...overrides,
  }
  for (const k of Object.keys(claims)) if (claims[k] === undefined) delete claims[k]
  const head = b64({ alg, kid, typ: 'JWT' })
  const body = b64(claims)
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url')
  return `${head}.${body}.${sig}`
}

let srv
let keys = [jwkOf(publicKey, 'key1')]
let fetches = 0
const fetcher = async () => {
  fetches++
  return { keys, maxAgeMs: 3600_000 }
}
before(async () => {
  srv = await startTestServer({ googleClientId: CLIENT_ID, googleKeyFetcher: fetcher })
})
after(() => srv.close())

const google = (c, credential) => c.post('/api/auth/google', { credential })

test('config endpoint', async () => {
  const r = await srv.client().get('/api/auth/config')
  assert.deepEqual(r.json, { googleClientId: CLIENT_ID })
  const plain = await startTestServer()
  try {
    assert.deepEqual((await plain.client().get('/api/auth/config')).json, { googleClientId: null })
    const r2 = await google(plain.client(), token())
    assert.equal(r2.status, 404)
    assert.equal(r2.json.error.code, 'google_unavailable')
  } finally {
    await plain.close()
  }
})

test('valid token creates the account, the next one reuses it', async () => {
  const c = srv.client()
  const first = await google(c, token({ sub: 'sub-first', email: 'Fotima.R@example.com' }))
  assert.equal(first.status, 200)
  assert.equal(first.json.created, true)
  const u = first.json.user
  assert.equal(u.username, 'fotima.r')
  assert.equal(u.displayName, 'Fotima R')
  assert.equal(u.photo, null)
  assert.equal(u.role, 'user')
  assert.equal(u.hasPassword, false)
  assert.equal(u.provider, 'google')
  assert.equal((await c.get('/api/auth/me')).json.user.id, u.id)
  assert.match(first.setCookies[0], /sh_session=.*HttpOnly/)

  const again = await google(srv.client(), token({ sub: 'sub-first', email: 'changed@example.com', name: 'New Name' }))
  assert.equal(again.json.created, false)
  assert.equal(again.json.user.id, u.id)

  // e-mail and sub are stored, but never returned anywhere
  const row = srv.db.prepare('SELECT email, google_sub, password_hash FROM users WHERE id = ?').get(u.id)
  assert.equal(row.google_sub, 'sub-first')
  assert.equal(row.email, 'Fotima.R@example.com')
  assert.equal(row.password_hash, null)
  const admin = await srv.admin('g_admin')
  const everything = [
    first.text,
    again.text,
    (await c.get('/api/auth/me')).text,
    (await admin.get('/api/admin/users')).text,
    (await admin.get('/api/admin/log')).text,
    (await admin.get(`/api/users/by-username/${u.username}`)).text,
    (await admin.get('/api/users?q=fotima')).text,
  ].join('\n')
  assert.ok(!everything.includes('example.com'))
  assert.ok(!everything.includes('sub-first'))
  assert.equal((await admin.get('/api/admin/users?q=fotima.r')).json.users[0].provider, 'google')
  const pw = await srv.user('pw_user')
  assert.equal(pw.me.provider, 'password')
  assert.equal(pw.me.hasPassword, true)
})

test('tokens that do not verify are refused with google_invalid', async () => {
  const now = Math.floor(Date.now() / 1000)
  const claimsOnly = { iss: 'accounts.google.com', aud: CLIENT_ID, sub: 'x', email: 'a@b.c', email_verified: true, iat: now, exp: now + 99 }
  const bad = {
    'wrong audience': token({ aud: 'someone-else' }),
    'wrong issuer': token({ iss: 'https://evil.example' }),
    expired: token({ exp: now - 10 }),
    'issued in the future': token({ iat: now + 600 }),
    'unverified e-mail': token({ email_verified: false }),
    'no email_verified': token({ email_verified: undefined }),
    'no sub': token({ sub: undefined }),
    'wrong signature (other key)': token({}, { key: other.privateKey }),
    'unknown kid': token({}, { kid: 'nope' }),
    'alg none': `${b64({ alg: 'none', kid: 'key1' })}.${b64(claimsOnly)}.`,
    'alg HS256': (() => {
      const h = b64({ alg: 'HS256', kid: 'key1' })
      const p = b64(claimsOnly)
      return `${h}.${p}.${crypto.createHmac('sha256', 'k').update(`${h}.${p}`).digest('base64url')}`
    })(),
    'tampered payload': (() => {
      const [h, , s] = token().split('.')
      return `${h}.${b64({ ...claimsOnly, sub: 'admin' })}.${s}`
    })(),
    garbage: 'not.a.token',
    'no dots': 'abc',
  }
  const before = srv.db.prepare('SELECT COUNT(*) AS n FROM users').get().n
  for (const [name, credential] of Object.entries(bad)) {
    const r = await google(srv.client(), credential)
    assert.equal(r.status, 401, name)
    assert.equal(r.json.error.code, 'google_invalid', name)
  }
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users').get().n, before)
  // accepted variants of the same claims
  assert.equal((await google(srv.client(), token({ sub: 'sub-ok1', iss: 'accounts.google.com', email_verified: 'true' }))).status, 200)
  assert.equal((await google(srv.client(), token({ sub: 'sub-ok2', iat: now + 30 }))).status, 200) // within clock skew
})

test('validation: missing or non-string credential, and Origin check', async () => {
  for (const body of [{}, { credential: '' }, { credential: 5 }]) {
    const r = await srv.client().post('/api/auth/google', body)
    assert.equal(r.status, 400)
    assert.equal(r.json.error.code, 'validation')
    assert.ok(r.json.error.fields.credential)
  }
  assert.equal((await srv.client().post('/api/auth/google', { credential: 'x' }, { origin: false })).status, 403)
})

test('keys are cached and an unknown kid does not trigger a fetch storm', async () => {
  const s = await startTestServer({ googleClientId: CLIENT_ID, googleKeyFetcher: fetcher })
  try {
    const n = fetches
    await google(s.client(), token({ sub: 'cache-1' }))
    await google(s.client(), token({ sub: 'cache-2' }))
    assert.equal(fetches - n, 1)
    for (let i = 0; i < 3; i++) await google(s.client(), token({}, { kid: 'unknown' + i }))
    assert.ok(fetches - n <= 2) // at most one extra refetch inside a minute
  } finally {
    await s.close()
  }
})

test('a rotated key is picked up by one refetch', async () => {
  const newKey = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
  const old = keys
  const s = await startTestServer({ googleClientId: CLIENT_ID, googleKeyFetcher: fetcher })
  try {
    // never loaded yet: the first request loads whatever is current, including the new key
    keys = [jwkOf(publicKey, 'key1'), jwkOf(newKey.publicKey, 'key2')]
    const r = await google(s.client(), token({ sub: 'rot-1' }, { kid: 'key2', key: newKey.privateKey }))
    assert.equal(r.status, 200)
  } finally {
    keys = old
    await s.close()
  }
})

test('username derivation and collisions get digits', async () => {
  const names = []
  const emails = ['tom@example.com', 'tom@other.org', 'tom@third.net', 'a@x.com', 'wei.rd+tag@x.com', '.dots..here.@x.com']
  for (const [i, email] of emails.entries()) {
    const r = await google(srv.client(), token({ sub: `coll-${i}`, email, name: undefined }))
    assert.equal(r.status, 200, email)
    names.push(r.json.user.username)
    assert.equal(r.json.user.displayName, r.json.user.username) // no name in the token
  }
  assert.deepEqual(names.slice(0, 3), ['tom', 'tom2', 'tom3'])
  assert.match(names[3], /^auser/)
  assert.equal(names[4], 'wei.rdtag')
  assert.equal(names[5], 'dots.here')
  for (const n of names) assert.match(n, /^[a-z0-9._]{3,24}$/)
  // collides with a password account as well
  await srv.user('someone')
  const r = await google(srv.client(), token({ sub: 'coll-x', email: 'someone@example.com' }))
  assert.equal(r.json.user.username, 'someone2')
  const long = await google(srv.client(), token({ sub: 'coll-l', email: 'l@x.com', name: 'N'.repeat(80) }))
  assert.equal(long.json.user.displayName.length, 40)
})

test('blocked Google users are refused', async () => {
  const c = srv.client()
  const first = await google(c, token({ sub: 'blk-1', email: 'blk@example.com' }))
  const admin = await srv.admin('g_admin2')
  await admin.patch(`/api/admin/users/${first.json.user.id}`, { status: 'blocked' })
  assert.equal((await c.get('/api/auth/me')).status, 401)
  const r = await google(srv.client(), token({ sub: 'blk-1', email: 'blk@example.com' }))
  assert.equal(r.status, 403)
  assert.equal(r.json.error.code, 'blocked')
  await admin.patch(`/api/admin/users/${first.json.user.id}`, { status: 'active' })
  assert.equal((await google(srv.client(), token({ sub: 'blk-1' }))).status, 200)
})

test('a passwordless account cannot log in with a password', async () => {
  const g = await google(srv.client(), token({ sub: 'nopw-1', email: 'nopw@example.com' }))
  const name = g.json.user.username
  for (const password of ['x', 'anything at all', PASSWORD]) {
    const r = await srv.client().post('/api/auth/login', { username: name, password })
    assert.equal(r.status, 401)
    assert.equal(r.json.error.code, 'invalid_credentials')
  }
  const unknown = await srv.client().post('/api/auth/login', { username: 'no_such_user_x', password: 'anything at all' })
  const known = await srv.client().post('/api/auth/login', { username: name, password: 'anything at all' })
  assert.deepEqual(unknown.json, known.json)
})

test('set a first password, then password login works and "current" is needed', async () => {
  const c = srv.client()
  const g = await google(c, token({ sub: 'setpw-1', email: 'setpw@example.com' }))
  const second = srv.client()
  await google(second, token({ sub: 'setpw-1' }))
  assert.equal((await c.put('/api/me/password', { next: 'short' })).status, 400)
  assert.equal((await c.put('/api/me/password', { next: 'my first password' })).status, 204)
  const me = (await c.get('/api/auth/me')).json.user
  assert.equal(me.hasPassword, true)
  assert.equal(me.provider, 'google')
  assert.equal((await second.get('/api/auth/me')).status, 401) // other sessions ended
  assert.equal((await srv.client().post('/api/auth/login', { username: g.json.user.username, password: 'my first password' })).status, 200)
  const noCurrent = await c.put('/api/me/password', { next: 'another password' })
  assert.equal(noCurrent.status, 400)
  assert.ok(noCurrent.json.error.fields.current)
  assert.equal((await c.put('/api/me/password', { current: 'my first password', next: 'another password' })).status, 204)
})

test('delete a passwordless account by typing its username', async () => {
  const c = srv.client()
  const g = await google(c, token({ sub: 'del-1', email: 'del@example.com' }))
  const name = g.json.user.username
  for (const body of [{}, { confirm: 'wrong' }, { password: 'whatever pass' }, { confirm: 5 }]) {
    const r = await c.del('/api/me', body)
    assert.equal(r.status, 400, JSON.stringify(body))
    assert.equal(r.json.error.code, 'validation')
    assert.ok(r.json.error.fields.confirm)
  }
  assert.equal((await c.get('/api/auth/me')).status, 200)
  assert.equal((await c.del('/api/me', { confirm: name.toUpperCase() })).status, 204)
  assert.equal((await c.get('/api/auth/me')).status, 401)
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE google_sub = ?').get('del-1').n, 0)
  assert.equal((await google(srv.client(), token({ sub: 'del-1', email: 'del@example.com' }))).json.created, true)
})

test('the same rate limit as login applies', async () => {
  const s = await startTestServer({ googleClientId: CLIENT_ID, googleKeyFetcher: fetcher, limits: { loginIp: 3 } })
  try {
    const c = s.client()
    for (let i = 0; i < 3; i++) assert.equal((await google(c, 'bad.token.here')).status, 401)
    const r = await google(c, token())
    assert.equal(r.status, 429)
    assert.equal(r.json.error.code, 'too_many_attempts')
    assert.ok(r.headers.get('retry-after'))
  } finally {
    await s.close()
  }
})

test('CSP and COOP only change when the client id is set', async () => {
  const withId = await srv.client().get('/api/health')
  const csp = withId.headers.get('content-security-policy')
  assert.match(csp, /script-src[^;]*https:\/\/accounts\.google\.com\/gsi\/client/)
  assert.match(csp, /connect-src[^;]*https:\/\/accounts\.google\.com\/gsi\//)
  assert.match(csp, /frame-src[^;]*https:\/\/accounts\.google\.com\/gsi\//)
  assert.match(csp, /style-src[^;]*https:\/\/accounts\.google\.com\/gsi\/style/)
  assert.equal(withId.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups')
  const plain = await startTestServer()
  try {
    const r = await plain.client().get('/api/health')
    assert.ok(!r.headers.get('content-security-policy').includes('google'))
    assert.equal(r.headers.get('cross-origin-opener-policy'), 'same-origin')
  } finally {
    await plain.close()
  }
})

test('the page CSP also gets the Google sources', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'stylehub-gdist-'))
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>x</title><script>1</script>')
  const s = await startTestServer({ googleClientId: CLIENT_ID, distDir: dist })
  try {
    const csp = (await s.client().get('/')).headers.get('content-security-policy')
    assert.match(csp, /accounts\.google\.com\/gsi\/client/)
    assert.match(csp, /sha256-/)
  } finally {
    await s.close()
    fs.rmSync(dist, { recursive: true, force: true })
  }
})

test('migration 2 keeps the data of a version 1 database', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stylehub-mig-'))
  const db = new DatabaseSync(path.join(dir, 'old.db'))
  try {
    db.exec('PRAGMA foreign_keys = ON')
    db.exec('CREATE TABLE schema_version (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)')
    const source = fs.readFileSync(new URL('../db.js', import.meta.url), 'utf8')
    db.exec(/version: 1,\s*sql: `([\s\S]*?)`,\s*\},/.exec(source)[1])
    db.exec("INSERT INTO schema_version VALUES (1, 'x')")
    db.exec("INSERT INTO users (username, display_name, password_hash, created_at) VALUES ('old', 'Old', 'hash', 'x'), ('old2', 'Old2', 'hash', 'x')")
    db.exec("INSERT INTO follows VALUES (1, 2, 'x')")
    db.exec("INSERT INTO messages (from_id, to_id, body, created_at) VALUES (1, 2, 'hi', 'x')")
    migrate(db)
    assert.deepEqual(db.prepare('SELECT version FROM schema_version ORDER BY version').all().map((r) => r.version), [1, 2, 3])
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2)
    assert.equal(db.prepare('SELECT password_hash FROM users WHERE id = 1').get().password_hash, 'hash')
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM follows').get().n, 1)
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 1)
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1)
    db.prepare("INSERT INTO users (username, display_name, password_hash, created_at, google_sub) VALUES ('g', 'G', NULL, 'x', 's')").run()
    db.exec('DELETE FROM users WHERE id = 1')
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM follows').get().n, 0) // cascades still work
  } finally {
    db.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
