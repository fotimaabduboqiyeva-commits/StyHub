import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startTestServer, Client, PASSWORD } from '../test-helpers.js'

let srv
before(async () => {
  srv = await startTestServer()
})
after(() => srv.close())

test('register, me, logout, login', async () => {
  const c = srv.client()
  const reg = await c.post('/api/auth/register', { username: 'Fotima', password: PASSWORD, displayName: ' Fotima A ' })
  assert.equal(reg.status, 201)
  assert.equal(reg.json.user.username, 'fotima')
  assert.equal(reg.json.user.displayName, 'Fotima A')
  assert.equal(reg.json.user.role, 'user')
  assert.equal(reg.json.user.photo, null)
  assert.ok(!('password_hash' in reg.json.user) && !/scrypt/.test(reg.text))

  const me = await c.get('/api/auth/me')
  assert.equal(me.status, 200)
  assert.equal(me.json.user.username, 'fotima')

  assert.equal((await c.post('/api/auth/logout')).status, 204)
  assert.equal((await c.get('/api/auth/me')).status, 401)
  assert.equal((await c.get('/api/auth/me')).json.error.code, 'unauthorized')
  // logging out again (not logged in) is fine
  assert.equal((await srv.client().post('/api/auth/logout')).status, 204)

  const login = await c.post('/api/auth/login', { username: 'FOTIMA', password: PASSWORD })
  assert.equal(login.status, 200)
  assert.equal(login.json.user.id, reg.json.user.id)
  assert.equal((await c.get('/api/auth/me')).status, 200)
})

test('displayName defaults to the username', async () => {
  const c = await srv.user('plainname')
  assert.equal(c.me.displayName, 'plainname')
})

test('register validation errors carry fields', async () => {
  const c = srv.client()
  for (const username of ['ab', 'a'.repeat(25), '.dot', 'dot.', 'a..b', 'sp ace', 'ü_ser', '']) {
    const r = await c.post('/api/auth/register', { username, password: PASSWORD })
    assert.equal(r.status, 400, username)
    assert.equal(r.json.error.code, 'validation')
    assert.ok(r.json.error.fields.username, username)
  }
  const short = await c.post('/api/auth/register', { username: 'okname', password: 'short' })
  assert.ok(short.json.error.fields.password)
  const long = await c.post('/api/auth/register', { username: 'okname', password: 'x'.repeat(73) })
  assert.ok(long.json.error.fields.password)
  const dn = await c.post('/api/auth/register', { username: 'okname', password: PASSWORD, displayName: 'x'.repeat(41) })
  assert.ok(dn.json.error.fields.displayName)
  const ok = await c.post('/api/auth/register', { username: 'a.b_c', password: 'x'.repeat(72) })
  assert.equal(ok.status, 201)
})

test('body must be JSON object, with the right content type', async () => {
  const c = srv.client()
  const bad = await c.post('/api/auth/register', undefined, { raw: '{nope' })
  assert.equal(bad.status, 400)
  assert.equal(bad.json.error.code, 'validation')
  const arr = await c.post('/api/auth/register', [1, 2])
  assert.equal(arr.json.error.code, 'validation')
  const empty = await c.post('/api/auth/register', undefined)
  assert.equal(empty.json.error.code, 'validation')
  const form = await c.post('/api/auth/register', undefined, {
    raw: 'username=abc&password=whatever1',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  })
  assert.equal(form.status, 400)
  assert.equal(form.json.error.code, 'validation')
})

test('duplicate usernames, also with different case', async () => {
  await srv.user('dupe')
  const r = await srv.client().post('/api/auth/register', { username: 'DuPe', password: PASSWORD })
  assert.equal(r.status, 409)
  assert.equal(r.json.error.code, 'username_taken')
})

test('wrong password and unknown user give the same answer', async () => {
  await srv.user('victim')
  const c = srv.client()
  const wrong = await c.post('/api/auth/login', { username: 'victim', password: 'not the password' })
  const unknown = await c.post('/api/auth/login', { username: 'nobody_here', password: 'not the password' })
  assert.equal(wrong.status, 401)
  assert.equal(unknown.status, 401)
  assert.equal(wrong.json.error.code, 'invalid_credentials')
  assert.deepEqual(wrong.json, unknown.json)
  const missing = await c.post('/api/auth/login', { username: 'victim' })
  assert.equal(missing.json.error.code, 'validation')
  assert.ok(missing.json.error.fields.password)
})

test('cookie flags', async () => {
  const r = await srv.client().post('/api/auth/register', { username: 'cookieguy', password: PASSWORD })
  const cookie = r.setCookies.find((x) => x.startsWith('sh_session='))
  assert.ok(cookie)
  assert.match(cookie, /HttpOnly/)
  assert.match(cookie, /SameSite=Lax/)
  assert.match(cookie, /Path=\//)
  assert.match(cookie, /Max-Age=2592000/)
  assert.doesNotMatch(cookie, /Secure/)
  assert.ok(cookie.split(';')[0].length > 'sh_session='.length + 40)
})

test('logout clears the cookie and ends the session on the server', async () => {
  const c = await srv.user('leaver')
  const saved = c.cookie
  const out = await c.post('/api/auth/logout')
  assert.match(out.setCookies[0], /Max-Age=0/)
  const old = new Client(srv.url)
  old.cookie = saved
  assert.equal((await old.get('/api/auth/me')).status, 401)
})

test('Origin / Referer must match the Host on mutating requests', async () => {
  const c = srv.client()
  const body = { username: 'originuser', password: PASSWORD }
  const none = await c.post('/api/auth/register', body, { origin: false })
  assert.equal(none.status, 403)
  assert.equal(none.json.error.code, 'forbidden')
  const evil = await c.post('/api/auth/register', body, { headers: { Origin: 'https://evil.example' } })
  assert.equal(evil.status, 403)
  const nul = await c.post('/api/auth/register', body, { headers: { Origin: 'null' } })
  assert.equal(nul.status, 403)
  const referer = await c.post('/api/auth/register', body, { origin: false, headers: { Referer: srv.url + '/page' } })
  assert.equal(referer.status, 201)
  // GET needs no Origin
  assert.equal((await c.get('/api/auth/me', { origin: false })).status, 200)
})

test('body size limits answer payload_too_large', async () => {
  const c = srv.client()
  const big = await c.post('/api/auth/register', { username: 'bigbody', password: PASSWORD, displayName: 'x'.repeat(150 * 1024) })
  assert.equal(big.status, 413)
  assert.equal(big.json.error.code, 'payload_too_large')
})

test('security headers and health', async () => {
  const r = await srv.client().get('/api/health')
  assert.equal(r.status, 200)
  assert.equal(r.json.status, 'ok')
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(r.headers.get('x-frame-options'), 'DENY')
  assert.ok(r.headers.get('referrer-policy'))
  const csp = r.headers.get('content-security-policy')
  assert.match(csp, /https:\/\/images\.unsplash\.com/)
  assert.match(csp, /https:\/\/api\.openverse\.org/)
  assert.match(csp, /img-src[^;]*data:/)
  assert.match(csp, /img-src[^;]*blob:/)
  assert.equal(r.headers.get('cache-control'), 'no-store')
  const nf = await srv.client().get('/api/nothing-here')
  assert.equal(nf.status, 404)
  assert.equal(nf.json.error.code, 'not_found')
})

test('SQL injection strings are just text', async () => {
  const c = await srv.user('sqlguy')
  const r = await srv.client().post('/api/auth/login', { username: "x' OR '1'='1", password: "' OR 1=1 --" })
  assert.equal(r.status, 401)
  const s = await c.get('/api/users?q=' + encodeURIComponent("'; DROP TABLE users; --"))
  assert.equal(s.status, 200)
  assert.equal((await c.get('/api/auth/me')).status, 200)
})

test('login rate limit per username and per IP, with Retry-After', async () => {
  const limited = await startTestServer({ limits: { loginUser: 3, loginIp: 5, registerIp: 3, registerUser: 2 } })
  try {
    await limited.user('target')
    const c = limited.client()
    for (let i = 0; i < 3; i++) {
      assert.equal((await c.post('/api/auth/login', { username: 'target', password: 'wrong password' })).status, 401)
    }
    const locked = await c.post('/api/auth/login', { username: 'target', password: 'wrong password' })
    assert.equal(locked.status, 429)
    assert.equal(locked.json.error.code, 'too_many_attempts')
    assert.ok(Number(locked.headers.get('retry-after')) > 0)
    // even the right password is refused while locked
    assert.equal((await c.post('/api/auth/login', { username: 'target', password: PASSWORD })).status, 429)
    // other usernames still work until the IP limit (5 failures in total, 3 already used)
    for (let i = 0; i < 2; i++) await c.post('/api/auth/login', { username: 'other' + i, password: 'wrong password' })
    const ipLocked = await c.post('/api/auth/login', { username: 'another', password: 'wrong password' })
    assert.equal(ipLocked.status, 429)
  } finally {
    await limited.close()
  }
})

test('register rate limit per IP and per username', async () => {
  const limited = await startTestServer({ limits: { registerIp: 4, registerUser: 2 } })
  try {
    const c = limited.client()
    assert.equal((await c.post('/api/auth/register', { username: 'same_name', password: PASSWORD })).status, 201)
    assert.equal((await c.post('/api/auth/register', { username: 'same_name', password: PASSWORD })).status, 409)
    const third = await c.post('/api/auth/register', { username: 'same_name', password: PASSWORD })
    assert.equal(third.status, 429)
    assert.ok(third.headers.get('retry-after'))
    assert.equal((await c.post('/api/auth/register', { username: 'name_two', password: PASSWORD })).status, 201)
    assert.equal((await c.post('/api/auth/register', { username: 'name_three', password: PASSWORD })).status, 429)
  } finally {
    await limited.close()
  }
})

test('Secure cookie with COOKIE_SECURE and with TRUST_PROXY + https', async () => {
  const s1 = await startTestServer({ cookieSecure: true })
  try {
    const r = await s1.client().post('/api/auth/register', { username: 'secure1', password: PASSWORD })
    assert.match(r.setCookies[0], /; Secure/)
    assert.ok(r.headers.get('strict-transport-security'))
  } finally {
    await s1.close()
  }
  const s2 = await startTestServer({ trustProxy: true })
  try {
    const https = await s2.client().post('/api/auth/register', { username: 'secure2', password: PASSWORD }, { headers: { 'X-Forwarded-Proto': 'https' } })
    assert.match(https.setCookies[0], /; Secure/)
  } finally {
    await s2.close()
  }
  // without TRUST_PROXY the header is ignored
  const r = await srv.client().post('/api/auth/register', { username: 'secure3', password: PASSWORD }, { headers: { 'X-Forwarded-Proto': 'https' } })
  assert.doesNotMatch(r.setCookies[0], /; Secure/)
})

test('passwords are stored as salted scrypt hashes', async () => {
  await srv.user('hash_a')
  await srv.user('hash_b')
  const rows = srv.db.prepare("SELECT password_hash FROM users WHERE username IN ('hash_a','hash_b')").all()
  assert.equal(rows.length, 2)
  for (const r of rows) assert.match(r.password_hash, /^scrypt\$16384\$8\$1\$/)
  assert.notEqual(rows[0].password_hash, rows[1].password_hash)
  assert.ok(!rows[0].password_hash.includes(PASSWORD))
  const sess = srv.db.prepare('SELECT token_hash FROM sessions LIMIT 1').get()
  assert.match(sess.token_hash, /^[0-9a-f]{64}$/)
})
