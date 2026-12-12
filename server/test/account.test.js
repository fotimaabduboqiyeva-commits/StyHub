import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startTestServer, Client, PASSWORD, PHOTO_JPEG, PHOTO_PNG, PHOTO_WEBP } from '../test-helpers.js'

let srv
before(async () => {
  srv = await startTestServer()
})
after(() => srv.close())

test('profile edit and validation', async () => {
  const c = await srv.user('profiler')
  const ok = await c.patch('/api/me', { displayName: '  Özgür Şahin ', bio: 'Salom\ndunyo' })
  assert.equal(ok.status, 200)
  assert.equal(ok.json.user.displayName, 'Özgür Şahin')
  assert.equal(ok.json.user.bio, 'Salom\ndunyo')
  assert.equal((await c.get('/api/auth/me')).json.user.displayName, 'Özgür Şahin')

  const bad = await c.patch('/api/me', { displayName: '', bio: 'x'.repeat(161) })
  assert.equal(bad.status, 400)
  assert.ok(bad.json.error.fields.displayName)
  assert.ok(bad.json.error.fields.bio)
  assert.equal((await c.patch('/api/me', { displayName: 5 })).status, 400)
  // role cannot be changed this way
  const sneaky = await c.patch('/api/me', { role: 'admin', username: 'other' })
  assert.equal(sneaky.json.user.role, 'user')
  assert.equal(sneaky.json.user.username, 'profiler')
  assert.equal((await srv.client().patch('/api/me', { bio: 'x' })).status, 401)
})

test('photo validation', async () => {
  const c = await srv.user('photoguy')
  for (const photo of [PHOTO_JPEG, PHOTO_PNG, PHOTO_WEBP]) {
    const r = await c.patch('/api/me', { photo })
    assert.equal(r.status, 200, photo.slice(0, 30))
    assert.equal(r.json.user.photo, photo)
  }
  const cleared = await c.patch('/api/me', { photo: null })
  assert.equal(cleared.json.user.photo, null)
  const bads = [
    'https://example.com/a.png',
    'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'data:text/html;base64,PHNjcmlwdD4=',
    'data:image/png;base64,not base64!',
    PHOTO_JPEG.replace('image/jpeg', 'image/png'), // content does not match type
    123,
  ]
  for (const photo of bads) {
    const r = await c.patch('/api/me', { photo })
    assert.equal(r.status, 400, String(photo).slice(0, 40))
    assert.ok(r.json.error.fields.photo)
  }
  const huge = 'data:image/jpeg;base64,' + '/9j/'.repeat(100_001)
  const tooBig = await c.patch('/api/me', { photo: huge })
  assert.equal(tooBig.status, 400)
  assert.ok(tooBig.json.error.fields.photo)
  // exactly the limit passes
  const prefix = 'data:image/jpeg;base64,'
  const atLimit = prefix + '/9j/'.repeat(Math.floor((400_000 - prefix.length) / 4))
  assert.ok(atLimit.length > 399_990 && atLimit.length <= 400_000)
  assert.equal((await c.patch('/api/me', { photo: atLimit })).status, 200)
})

test('password change ends other sessions, keeps this one', async () => {
  const a = await srv.user('pwchanger')
  const b = new Client(srv.url)
  assert.equal((await b.post('/api/auth/login', { username: 'pwchanger', password: PASSWORD })).status, 200)
  const sock = await b.socket()
  await sock.opened

  const wrong = await a.put('/api/me/password', { current: 'wrong wrong', next: 'a brand new pass' })
  assert.equal(wrong.status, 401)
  assert.equal(wrong.json.error.code, 'invalid_credentials')
  const weak = await a.put('/api/me/password', { current: PASSWORD, next: 'short' })
  assert.equal(weak.status, 400)
  assert.ok(weak.json.error.fields.next)

  assert.equal((await a.put('/api/me/password', { current: PASSWORD, next: 'a brand new pass' })).status, 204)
  assert.equal((await a.get('/api/auth/me')).status, 200)
  assert.equal((await b.get('/api/auth/me')).status, 401)
  assert.equal(await sock.closed, 4401)
  assert.equal((await srv.client().post('/api/auth/login', { username: 'pwchanger', password: PASSWORD })).status, 401)
  assert.equal((await srv.client().post('/api/auth/login', { username: 'pwchanger', password: 'a brand new pass' })).status, 200)
})

test('wrong current password is rate limited', async () => {
  const limited = await startTestServer({ limits: { password: 2 } })
  try {
    const c = await limited.user('slowdown')
    for (let i = 0; i < 2; i++) assert.equal((await c.put('/api/me/password', { current: 'nope nope nope', next: 'new password 1' })).status, 401)
    const r = await c.put('/api/me/password', { current: PASSWORD, next: 'new password 1' })
    assert.equal(r.status, 429)
    assert.ok(r.headers.get('retry-after'))
  } finally {
    await limited.close()
  }
})

test('account deletion removes follows, messages and sessions', async () => {
  const a = await srv.user('leaving')
  const b = await srv.user('staying')
  await a.post(`/api/users/${b.me.id}/follow`)
  await b.post(`/api/users/${a.me.id}/follow`)
  await a.post(`/api/chats/${b.me.id}/messages`, { text: 'bye' })
  await b.post(`/api/chats/${a.me.id}/messages`, { text: 'ok' })
  const sock = await a.socket()
  await sock.opened

  assert.equal((await a.del('/api/me', { password: 'wrong wrong' })).status, 401)
  assert.equal((await a.del('/api/me', {})).status, 400)
  const gone = await a.del('/api/me', { password: PASSWORD })
  assert.equal(gone.status, 204)
  const closed = await sock.next((f) => f.type === 'account')
  assert.equal(closed.status, 'deleted')
  assert.equal(await sock.closed, 4401)

  assert.equal((await a.get('/api/auth/me')).status, 401)
  assert.equal((await srv.client().post('/api/auth/login', { username: 'leaving', password: PASSWORD })).status, 401)
  assert.equal((await b.get('/api/chats')).json.chats.length, 0)
  assert.equal((await b.get('/api/me/following')).json.total, 0)
  assert.equal((await b.get('/api/me/followers')).json.total, 0)
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM messages WHERE from_id = ? OR to_id = ?').get(a.me.id, a.me.id).n, 0)
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(a.me.id).n, 0)
  // the username can be registered again
  assert.equal((await srv.client().post('/api/auth/register', { username: 'leaving', password: PASSWORD })).status, 201)
})

test('the last admin cannot delete their own account', async () => {
  const s = await startTestServer()
  try {
    const admin = await s.admin('onlyadmin')
    const r = await admin.del('/api/me', { password: PASSWORD })
    assert.equal(r.status, 409)
    assert.equal(r.json.error.code, 'last_admin')
    assert.equal((await admin.get('/api/auth/me')).status, 200)
  } finally {
    await s.close()
  }
})

test('state sync: empty, save, read back, overwrite', async () => {
  const c = await srv.user('syncer')
  const empty = await c.get('/api/me/state')
  assert.deepEqual(empty.json, { state: null, updatedAt: null })
  const state = { liked: ['a', 'b'], saved: ['a'], boards: [{ id: 'b1', images: ['a'] }], comments: { a: [{ t: 'hi' }] } }
  const put = await c.put('/api/me/state', { state })
  assert.equal(put.status, 200)
  assert.ok(!Number.isNaN(Date.parse(put.json.updatedAt)))
  const got = await c.get('/api/me/state')
  assert.deepEqual(got.json.state, state)
  assert.equal(got.json.updatedAt, put.json.updatedAt)
  await c.put('/api/me/state', { state: { liked: [] } })
  assert.deepEqual((await c.get('/api/me/state')).json.state, { liked: [] })
  // other users do not see it
  const other = await srv.user('syncer2')
  assert.equal((await other.get('/api/me/state')).json.state, null)
})

test('state validation and size limit', async () => {
  const c = await srv.user('bigstate')
  for (const state of [null, [], 'text', 5]) {
    const r = await c.put('/api/me/state', { state })
    assert.equal(r.status, 400)
    assert.equal(r.json.error.code, 'validation')
  }
  assert.equal((await c.put('/api/me/state', {})).status, 400)
  // ~1.2 MB is fine (body limit for this route is 2 MB)
  const fine = await c.put('/api/me/state', { state: { blob: 'x'.repeat(1_200_000) } })
  assert.equal(fine.status, 200)
  // between 1.5 MB and 2 MB: refused by the JSON size rule
  const over = await c.put('/api/me/state', { state: { blob: 'x'.repeat(1_700_000) } })
  assert.equal(over.status, 413)
  assert.equal(over.json.error.code, 'payload_too_large')
  // above the 2 MB body limit
  const way = await c.put('/api/me/state', { state: { blob: 'x'.repeat(2_300_000) } })
  assert.equal(way.status, 413)
  // the stored state stayed the good one
  assert.equal((await c.get('/api/me/state')).json.state.blob.length, 1_200_000)
  assert.equal((await srv.client().get('/api/me/state')).status, 401)
})

test('last_seen_at is written at most once a minute', async () => {
  const c = await srv.user('seen_once')
  const read = () => srv.db.prepare('SELECT last_seen_at FROM users WHERE id = ?').get(c.me.id).last_seen_at
  await c.get('/api/me/counters')
  const first = read()
  assert.ok(first)
  await new Promise((r) => setTimeout(r, 30))
  await c.get('/api/me/counters')
  assert.equal(read(), first)
})
