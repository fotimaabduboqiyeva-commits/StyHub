import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { startTestServer, Client, PASSWORD } from '../test-helpers.js'
import { startServer, countState } from '../app.js'

const here = path.dirname(fileURLToPath(import.meta.url))
let srv
let admin
before(async () => {
  srv = await startTestServer()
  admin = await srv.admin('boss')
})
after(() => srv.close())

test('regular users and anonymous callers cannot use admin routes', async () => {
  const u = await srv.user('plain_user')
  const calls = [
    ['get', '/api/admin/stats'],
    ['get', '/api/admin/users'],
    ['get', '/api/admin/log'],
    ['patch', `/api/admin/users/${u.me.id}`, { status: 'blocked' }],
    ['post', `/api/admin/users/${u.me.id}/password`, { password: 'whatever pass' }],
    ['del', `/api/admin/users/${u.me.id}`],
  ]
  for (const [m, url, body] of calls) {
    const r = await u[m](url, body)
    assert.equal(r.status, 403, url)
    assert.equal(r.json.error.code, 'forbidden')
    assert.equal((await srv.client()[m](url, body)).status, 401, url)
  }
})

test('role is read from the database on every request', async () => {
  const u = await srv.user('promoted')
  assert.equal((await u.get('/api/admin/stats')).status, 403)
  await admin.patch(`/api/admin/users/${u.me.id}`, { role: 'admin' })
  assert.equal((await u.get('/api/admin/stats')).status, 200) // same cookie as before
  srv.db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(u.me.id) // changed behind the server's back
  assert.equal((await u.get('/api/admin/stats')).status, 403)
})

test('stats shape, totals and 30 complete UTC days', async () => {
  const s = await startTestServer()
  try {
    const adm = await s.admin('statsadmin')
    const a = await s.user('st_a')
    const b = await s.user('st_b')
    await a.post(`/api/users/${b.me.id}/follow`)
    await a.post(`/api/chats/${b.me.id}/messages`, { text: 'hello' })
    await a.put('/api/me/state', { state: { liked: ['1', '2', '3'], saved: ['1'], boards: [{}, {}], comments: { x: [1, 2], y: [3], z: 'bad' } } })
    await b.put('/api/me/state', { state: { liked: ['9'], boards: 'weird', comments: [] } })
    // an old registration shows up on its own day
    const old = new Date(Date.now() - 3 * 86400000).toISOString()
    s.db.prepare("UPDATE users SET created_at = ? WHERE username = 'st_b'").run(old)
    s.db.prepare("INSERT INTO users (username, display_name, password_hash, created_at, state_json) VALUES ('garbage', 'g', 'x', ?, '{not json')").run(new Date().toISOString())

    const r = await adm.get('/api/admin/stats')
    assert.equal(r.status, 200)
    const t = r.json.totals
    assert.deepEqual(Object.keys(t).sort(), ['active24h', 'active7d', 'admins', 'blocked', 'boards', 'comments', 'follows', 'likes', 'messages', 'messagesToday', 'new7d', 'newToday', 'online', 'saved', 'users'])
    assert.equal(t.users, 4)
    assert.equal(t.admins, 1)
    assert.equal(t.blocked, 0)
    assert.equal(t.follows, 1)
    assert.equal(t.messages, 1)
    assert.equal(t.messagesToday, 1)
    assert.equal(t.newToday, 3)
    assert.equal(t.new7d, 4)
    assert.deepEqual([t.likes, t.saved, t.boards, t.comments], [4, 1, 2, 3])
    assert.ok(t.online >= 3)
    assert.ok(!Number.isNaN(Date.parse(r.json.generatedAt)))

    for (const key of ['registrationsByDay', 'messagesByDay']) {
      const days = r.json[key]
      assert.equal(days.length, 30, key)
      for (let i = 0; i < 30; i++) {
        assert.match(days[i].date, /^\d{4}-\d{2}-\d{2}$/)
        assert.equal(typeof days[i].count, 'number')
        if (i > 0) assert.equal(Date.parse(days[i].date) - Date.parse(days[i - 1].date), 86400000)
      }
      assert.equal(days[29].date, new Date().toISOString().slice(0, 10))
    }
    const reg = Object.fromEntries(r.json.registrationsByDay.map((d) => [d.date, d.count]))
    assert.equal(reg[new Date().toISOString().slice(0, 10)], 3)
    assert.equal(reg[old.slice(0, 10)], 1)
    assert.equal(r.json.registrationsByDay.reduce((n, d) => n + d.count, 0), 4)
    assert.equal(r.json.messagesByDay[29].count, 1)
    assert.equal(r.json.messagesByDay.reduce((n, d) => n + d.count, 0), 1)
    assert.deepEqual(r.json.topUsers.map((u) => [u.username, u.followers]), [['st_b', 1]])
    assert.deepEqual(Object.keys(r.json.topUsers[0]).sort(), ['displayName', 'followers', 'id', 'photo', 'username'])
    // more statistics: popular pictures, engaged people, sign-in methods, hours, system
    assert.deepEqual(r.json.topLiked[0], { id: '1', count: 1 })
    assert.equal(r.json.topLiked.length, 4)
    assert.deepEqual(r.json.topSaved, [{ id: '1', count: 1 }])
    assert.equal(r.json.engagedUsers, 2)
    assert.deepEqual(r.json.providers, { password: 4, google: 0 })
    assert.equal(r.json.messagesByHour.length, 24)
    assert.equal(r.json.messagesByHour.reduce((n, h) => n + h.count, 0), 1)
    assert.equal(typeof r.json.system.uptimeSeconds, 'number')
  } finally {
    await s.close()
  }
})

test('countState tolerates any shape', () => {
  const zero = { likes: 0, saved: 0, boards: 0, comments: 0 }
  for (const v of ['null', '[]', '5', '"x"', '{}', '{bad', '{"liked":5,"saved":null,"boards":{},"comments":"x"}']) {
    assert.deepEqual(countState(v), zero, v)
  }
  assert.deepEqual(countState('{"liked":["a"],"saved":[1,2],"boards":[{}],"comments":{"a":[1],"b":[1,2],"__proto__":[1]}}'), {
    likes: 1,
    saved: 2,
    boards: 1,
    comments: 4,
  })
})

test('admin user list: filters, sort, paging, shape', async () => {
  const a = await srv.user('al_anna', { displayName: 'Anna' })
  const z = await srv.user('al_zed', { displayName: 'Zed' })
  await a.post(`/api/users/${z.me.id}/follow`)
  await a.post(`/api/chats/${z.me.id}/messages`, { text: 'x' })
  await admin.patch(`/api/admin/users/${z.me.id}`, { status: 'blocked' })

  const all = await admin.get('/api/admin/users?q=al_')
  assert.equal(all.json.total, 2)
  const anna = all.json.users.find((u) => u.username === 'al_anna')
  assert.deepEqual(Object.keys(anna).sort(), ['createdAt', 'displayName', 'followers', 'following', 'id', 'lastSeenAt', 'messagesSent', 'photo', 'provider', 'role', 'status', 'username'])
  assert.equal(anna.following, 1)
  assert.equal(anna.messagesSent, 1)
  assert.ok(!/password_hash|scrypt/i.test(all.text))
  const blocked = await admin.get('/api/admin/users?status=blocked&q=al_')
  assert.deepEqual(blocked.json.users.map((u) => u.username), ['al_zed'])
  assert.equal(blocked.json.users[0].followers, 1)
  assert.deepEqual((await admin.get('/api/admin/users?role=admin')).json.users.map((u) => u.username).sort(), ['boss', 'promoted'].filter((n) => n === 'boss'))
  assert.deepEqual((await admin.get('/api/admin/users?q=al_&sort=name')).json.users.map((u) => u.username), ['al_anna', 'al_zed'])
  assert.deepEqual((await admin.get('/api/admin/users?q=al_&sort=newest')).json.users.map((u) => u.username), ['al_zed', 'al_anna'])
  assert.deepEqual((await admin.get('/api/admin/users?q=al_&sort=oldest')).json.users.map((u) => u.username), ['al_anna', 'al_zed'])
  assert.deepEqual((await admin.get('/api/admin/users?q=al_&sort=followers')).json.users.map((u) => u.username), ['al_zed', 'al_anna'])
  assert.equal((await admin.get('/api/admin/users?q=al_&sort=seen')).status, 200)
  assert.equal((await admin.get('/api/admin/users?q=al_&limit=1&offset=1')).json.users.length, 1)
  for (const bad of ['sort=nope', 'status=weird', 'role=king', 'limit=x']) {
    const r = await admin.get('/api/admin/users?' + bad)
    assert.equal(r.status, 400, bad)
    assert.equal(r.json.error.code, 'validation')
  }
})

test('block and unblock: login refused, sessions and sockets ended', async () => {
  const u = await srv.user('victim_b')
  const second = new Client(srv.url)
  await second.post('/api/auth/login', { username: 'victim_b', password: PASSWORD })
  const sock = await u.socket()
  await sock.opened

  const r = await admin.patch(`/api/admin/users/${u.me.id}`, { status: 'blocked' })
  assert.equal(r.status, 200)
  assert.equal(r.json.user.status, 'blocked')
  assert.equal((await sock.next((f) => f.type === 'account')).status, 'blocked')
  assert.equal(await sock.closed, 4401)
  assert.equal((await u.get('/api/auth/me')).status, 401)
  assert.equal((await second.get('/api/auth/me')).status, 401)
  const login = await srv.client().post('/api/auth/login', { username: 'victim_b', password: PASSWORD })
  assert.equal(login.status, 403)
  assert.equal(login.json.error.code, 'blocked')
  // wrong password still looks like a normal failure
  assert.equal((await srv.client().post('/api/auth/login', { username: 'victim_b', password: 'wrong wrong' })).status, 401)
  // an old cookie cannot come back even if a session row survived
  const stale = new Client(srv.url)
  stale.cookie = u.cookie
  assert.equal((await stale.get('/api/auth/me')).status, 401)
  const sockBlocked = await stale.socket()
  assert.equal(await sockBlocked.closed, 4401)

  const back = await admin.patch(`/api/admin/users/${u.me.id}`, { status: 'active' })
  assert.equal(back.json.user.status, 'active')
  assert.equal((await srv.client().post('/api/auth/login', { username: 'victim_b', password: PASSWORD })).status, 200)
})

test('blocked status is enforced even when a session row survives', async () => {
  const u = await srv.user('survivor')
  srv.db.prepare("UPDATE users SET status = 'blocked' WHERE id = ?").run(u.me.id)
  const r = await u.get('/api/auth/me')
  assert.equal(r.status, 403)
  assert.equal(r.json.error.code, 'blocked')
  const s = await u.socket()
  assert.equal(await s.closed, 4401)
})

test('role changes, validation and self actions', async () => {
  const u = await srv.user('rolechange')
  const up = await admin.patch(`/api/admin/users/${u.me.id}`, { role: 'admin' })
  assert.equal(up.json.user.role, 'admin')
  const down = await admin.patch(`/api/admin/users/${u.me.id}`, { role: 'user' })
  assert.equal(down.json.user.role, 'user')
  for (const body of [{}, { role: 'king' }, { status: 'gone' }, { status: 5 }]) {
    const r = await admin.patch(`/api/admin/users/${u.me.id}`, body)
    assert.equal(r.status, 400, JSON.stringify(body))
    assert.equal(r.json.error.code, 'validation')
  }
  assert.equal((await admin.patch('/api/admin/users/999999', { status: 'blocked' })).status, 404)
  for (const [m, url, body] of [
    ['patch', `/api/admin/users/${admin.me.id}`, { status: 'blocked' }],
    ['patch', `/api/admin/users/${admin.me.id}`, { role: 'user' }],
    ['post', `/api/admin/users/${admin.me.id}/password`, { password: 'another pass 1' }],
    ['del', `/api/admin/users/${admin.me.id}`],
  ]) {
    const r = await admin[m](url, body)
    assert.equal(r.status, 400, url)
    assert.equal(r.json.error.code, 'self_action')
  }
  assert.equal((await admin.get('/api/auth/me')).json.user.role, 'admin')
})

test('password reset ends the sessions of that user', async () => {
  const u = await srv.user('resetme')
  assert.equal((await admin.post(`/api/admin/users/${u.me.id}/password`, { password: 'short' })).status, 400)
  assert.equal((await admin.post(`/api/admin/users/${u.me.id}/password`, { password: 'fresh password 7' })).status, 204)
  assert.equal((await u.get('/api/auth/me')).status, 401)
  assert.equal((await srv.client().post('/api/auth/login', { username: 'resetme', password: PASSWORD })).status, 401)
  assert.equal((await srv.client().post('/api/auth/login', { username: 'resetme', password: 'fresh password 7' })).status, 200)
  assert.equal((await admin.post('/api/admin/users/999999/password', { password: 'fresh password 7' })).status, 404)
})

test('delete a user', async () => {
  const u = await srv.user('doomed')
  const other = await srv.user('doomed_friend')
  await other.post(`/api/users/${u.me.id}/follow`)
  await other.post(`/api/chats/${u.me.id}/messages`, { text: 'x' })
  const sock = await u.socket()
  await sock.opened
  assert.equal((await admin.del(`/api/admin/users/${u.me.id}`)).status, 204)
  assert.equal((await sock.next((f) => f.type === 'account')).status, 'deleted')
  assert.equal((await u.get('/api/auth/me')).status, 401)
  assert.equal((await admin.del(`/api/admin/users/${u.me.id}`)).status, 404)
  assert.equal((await other.get('/api/me/following')).json.total, 0)
  assert.equal((await other.get('/api/chats')).json.chats.length, 0)
})

test('last admin protection', async () => {
  const s = await startTestServer()
  try {
    const only = await s.admin('solo')
    const second = await s.admin('duo')
    // two admins: one can act on the other, but not on themself
    assert.equal((await only.patch(`/api/admin/users/${only.me.id}`, { role: 'user' })).json.error.code, 'self_action')
    // make `duo` the only *active* admin by blocking... not possible through the API, so go through the DB
    // and check the guard used by every admin action.
    assert.equal((await only.patch(`/api/admin/users/${second.me.id}`, { role: 'user' })).status, 200)
    const third = await s.admin('trio')
    s.db.prepare("UPDATE users SET status = 'blocked' WHERE username = 'solo'").run()
    // `solo` is blocked now, so `trio` is the only active admin; `solo` (blocked, so cannot act) is irrelevant.
    // The one reachable case: the last admin deleting their own account.
    assert.equal((await third.del('/api/me', { password: PASSWORD })).json.error.code, 'last_admin')
    // With another active admin around it is allowed.
    await s.admin('quartet')
    assert.equal((await third.del('/api/me', { password: PASSWORD })).status, 204)
  } finally {
    await s.close()
  }
})

test('admin log records every change, newest first', async () => {
  const s = await startTestServer()
  try {
    const adm = await s.admin('logger')
    const u = await s.user('logged_user')
    await adm.patch(`/api/admin/users/${u.me.id}`, { status: 'blocked' })
    await adm.patch(`/api/admin/users/${u.me.id}`, { status: 'active' })
    await adm.patch(`/api/admin/users/${u.me.id}`, { role: 'admin' })
    await adm.post(`/api/admin/users/${u.me.id}/password`, { password: 'fresh password 7' })
    await adm.patch(`/api/admin/users/${u.me.id}`, { role: 'user' })
    await adm.del(`/api/admin/users/${u.me.id}`)
    const r = await adm.get('/api/admin/log')
    assert.equal(r.status, 200)
    assert.deepEqual(r.json.entries.map((e) => e.action), ['user.delete', 'user.role', 'user.password_reset', 'user.role', 'user.unblock', 'user.block'])
    const e = r.json.entries[1]
    assert.deepEqual(Object.keys(e).sort(), ['action', 'admin', 'at', 'details', 'id', 'target'])
    assert.deepEqual(e.admin, { id: adm.me.id, username: 'logger' })
    assert.deepEqual(e.target, { id: u.me.id, username: 'logged_user' })
    assert.deepEqual(e.details, { from: 'admin', to: 'user' })
    assert.ok(!Number.isNaN(Date.parse(e.at)))
    assert.ok(r.json.entries[0].id > r.json.entries[1].id)
    assert.equal((await adm.get('/api/admin/log?limit=2')).json.entries.length, 2)
    assert.equal(JSON.stringify(r.json).includes('fresh password'), false)
    // the entry survives the target being deleted
    assert.deepEqual(r.json.entries[0].target, { id: u.me.id, username: 'logged_user' })
  } finally {
    await s.close()
  }
})

test('admin:create script creates, promotes and rejects bad input', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stylehub-script-'))
  const dbPath = path.join(dir, 'script.db')
  const script = path.join(here, '..', 'create-admin.js')
  const run = (...args) =>
    spawnSync(process.execPath, [script, ...args], { env: { ...process.env, DB_PATH: dbPath, ADMIN_PASSWORD: '' }, encoding: 'utf8' })
  {
    const made = run('NewBoss', 'a long password 1')
    assert.equal(made.status, 0, made.stderr)
    assert.match(made.stdout, /newboss.*created/)
    assert.ok(!made.stdout.includes('a long password 1'))
    const again = run('newboss', 'another password 2')
    assert.equal(again.status, 0)
    assert.match(again.stdout, /promoted/)
    assert.equal(run('x', 'a long password 1').status, 1)
    assert.equal(run('okname', 'short').status, 1)
    assert.equal(run().status, 1)
    const viaEnv = spawnSync(process.execPath, [script, 'envboss'], {
      env: { ...process.env, DB_PATH: dbPath, ADMIN_PASSWORD: 'env password 33' },
      encoding: 'utf8',
    })
    assert.equal(viaEnv.status, 0, viaEnv.stderr)
  }
  // verify through a real server on the same file, then clean up
  const s = await startServer({ port: 0, host: '127.0.0.1', dbPath, distDir: dir })
  {
    {
      try {
        const c = new Client(s.url)
        const ok = await c.post('/api/auth/login', { username: 'newboss', password: 'another password 2' })
        assert.equal(ok.status, 200)
        assert.equal(ok.json.user.role, 'admin')
        assert.equal((await new Client(s.url).post('/api/auth/login', { username: 'newboss', password: 'a long password 1' })).status, 401)
        assert.equal((await c.get('/api/admin/stats')).status, 200)
      } finally {
        await s.close()
        fs.rmSync(dir, { recursive: true, force: true })
      }
    }
  }
})

test('ADMIN_USERNAME / ADMIN_PASSWORD bootstrap only when no admin exists', async () => {
  const s = await startTestServer({ adminUsername: 'Bootstrap', adminPassword: 'bootstrap pass 1' })
  try {
    const c = new Client(s.url)
    const r = await c.post('/api/auth/login', { username: 'bootstrap', password: 'bootstrap pass 1' })
    assert.equal(r.json.user.role, 'admin')
    const dbPath = s.cfg.dbPath
    const again = await startServer({ port: 0, host: '127.0.0.1', dbPath: dbPath + '.copy', adminUsername: 'x', adminPassword: 'short' })
    await again.close()
  } finally {
    await s.close()
  }
  // registration never makes admins
  const plain = await srv.client().post('/api/auth/register', { username: 'admin', password: PASSWORD })
  assert.equal(plain.json.user.role, 'user')
})

test('migrations are tracked in schema_version', () => {
  const rows = srv.db.prepare('SELECT version FROM schema_version ORDER BY version').all()
  assert.deepEqual(rows.map((r) => r.version), [1, 2, 3])
  assert.equal(srv.db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1)
  assert.equal(srv.db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal')
})

test('activity log records sign-ups, sign-ins, failures and log-outs, with groups and paging', async () => {
  const s = await startTestServer()
  try {
    const adm = await s.admin('logadmin')
    const u = s.client()
    await u.post('/api/auth/register', { username: 'log_user', password: PASSWORD })
    await u.post('/api/auth/logout')
    await u.post('/api/auth/login', { username: 'log_user', password: 'wrong-password-1' })
    await u.post('/api/auth/login', { username: 'log_user', password: PASSWORD })
    // an administrator action shows up in the same list
    const target = s.db.prepare("SELECT id FROM users WHERE username = 'log_user'").get()
    await adm.patch(`/api/admin/users/${target.id}`, { role: 'admin' })

    const all = await adm.get('/api/admin/activity')
    assert.equal(all.status, 200)
    const kinds = all.json.entries.map((e) => e.kind)
    for (const k of ['auth.register', 'auth.logout', 'auth.login_failed', 'auth.login', 'user.role']) assert.ok(kinds.includes(k), k)
    assert.equal(all.json.total, all.json.entries.length)
    assert.deepEqual(all.json.entries[0].kind, 'user.role') // newest first
    assert.equal(all.json.entries[0].target.username, 'log_user')
    const failed = await adm.get('/api/admin/activity?group=failed')
    assert.deepEqual(failed.json.entries.map((e) => [e.kind, e.user.username]), [['auth.login_failed', 'log_user']])
    // the password the person typed is never stored
    assert.ok(!JSON.stringify(all.json).includes('wrong-password-1'))
    const page = await adm.get('/api/admin/activity?limit=2&offset=1')
    assert.equal(page.json.entries.length, 2)
    assert.equal(page.json.total, all.json.total)
    assert.equal((await adm.get('/api/admin/activity?group=nope')).status, 400)
    for (const g of ['toString', 'constructor', '__proto__']) assert.equal((await adm.get(`/api/admin/activity?group=${g}`)).status, 400, g)
    const plain = await s.user('log_plain')
    assert.equal((await plain.get('/api/admin/activity')).status, 403)
  } finally {
    await s.close()
  }
})
