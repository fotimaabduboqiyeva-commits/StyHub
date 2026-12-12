// Rate limits under concurrency, WebSocket session checks and caps, static compression, Google key backoff.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import zlib from 'node:zlib'
import { startTestServer, openSocket, PASSWORD, sleep } from '../test-helpers.js'
import { pickEncoding } from '../static.js'
import { createGoogleVerifier, GoogleKeysError } from '../google.js'

test('parallel wrong-password logins cannot get past the per-user limit', async () => {
  const srv = await startTestServer({ limits: { loginUser: 5 } })
  try {
    await srv.user('victim')
    const results = await Promise.all(
      Array.from({ length: 20 }, () => srv.client().post('/api/auth/login', { username: 'victim', password: 'wrong password 1' })),
    )
    const counts = { 401: 0, 429: 0 }
    for (const r of results) counts[r.status] = (counts[r.status] ?? 0) + 1
    assert.equal(counts[401], 5, JSON.stringify(counts))
    assert.equal(counts[429], 15, JSON.stringify(counts))
    // the limit now also blocks the right password
    assert.equal((await srv.client().post('/api/auth/login', { username: 'victim', password: PASSWORD })).status, 429)
  } finally {
    await srv.close()
  }
})

test('a correct password does not use up a login slot', async () => {
  const srv = await startTestServer({ limits: { loginUser: 2, loginIp: 2 } })
  try {
    await srv.user('alice')
    for (let i = 0; i < 4; i++) {
      assert.equal((await srv.client().post('/api/auth/login', { username: 'alice', password: PASSWORD })).status, 200)
    }
  } finally {
    await srv.close()
  }
})

test('parallel wrong current passwords are limited too', async () => {
  const srv = await startTestServer({ limits: { password: 3 } })
  try {
    const c = await srv.user('bob')
    const results = await Promise.all(
      Array.from({ length: 10 }, () => c.put('/api/me/password', { current: 'nope nope 1', next: 'another pass 22' })),
    )
    const s401 = results.filter((r) => r.status === 401).length
    const s429 = results.filter((r) => r.status === 429).length
    assert.equal(s401, 3, results.map((r) => r.status).join(','))
    assert.equal(s429, 7)
  } finally {
    await srv.close()
  }
})

test('a socket is closed once its session is gone', async () => {
  const srv = await startTestServer({ wsSessionCheckMs: 100 })
  try {
    const c = await srv.user('carol')
    const s = await c.socket()
    await s.opened
    assert.equal(s.closeCode, null)
    // expire the session behind the server's back (no logout hook involved)
    srv.db.prepare('UPDATE sessions SET expires_at = ?').run(new Date(Date.now() - 1000).toISOString())
    assert.equal(await s.closed, 4401)
  } finally {
    await srv.close()
  }
})

test('concurrent WebSocket connections per address are capped', async () => {
  const srv = await startTestServer()
  try {
    const sockets = Array.from({ length: 20 }, () => openSocket(srv.url, null))
    // 20 unauthenticated sockets complete the handshake (then the server closes them with 4401)
    const settled = await Promise.allSettled(sockets.map((s) => s.opened))
    assert.ok(settled.every((r) => r.status === 'fulfilled'))
    // all 20 were let in (and closed as unauthorized); once closed, new ones are allowed again
    await Promise.all(sockets.map((s) => s.closed))
    await sleep(50)
    const again = openSocket(srv.url, null)
    await again.opened
    assert.equal(await again.closed, 4401)

    // hold 20 raw upgrade requests open (no handshake completion) and check the 21st is refused
    const held = []
    for (let i = 0; i < 20; i++) held.push(await rawUpgrade(srv.port, false))
    const refused = await rawUpgrade(srv.port, true)
    assert.match(refused, /^HTTP\/1\.1 429/)
    for (const sock of held) sock.destroy()
  } finally {
    await srv.close()
  }
})

// Sends a WebSocket upgrade. With wantReply, resolves the first response text; otherwise resolves the socket
// after the 101 arrived (the connection stays open and counts against the cap).
function rawUpgrade(port, wantReply) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      port,
      host: '127.0.0.1',
      path: '/ws',
      headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==' },
    })
    req.on('upgrade', (_res, socket) => (wantReply ? resolve('HTTP/1.1 101') : resolve(socket)))
    req.on('response', (res) => resolve(`HTTP/1.1 ${res.statusCode}`))
    req.on('error', reject)
    req.end()
  })
}

test('static files are served compressed when the client accepts it', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'stylehub-dist-'))
  fs.mkdirSync(path.join(dist, 'assets'))
  const big = 'console.log("hello world");\n'.repeat(500)
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><html><body><div id="root"></div></body></html>')
  fs.writeFileSync(path.join(dist, 'assets', 'app.js'), big)
  fs.writeFileSync(path.join(dist, 'assets', 'tiny.js'), 'x()')
  const srv = await startTestServer({ distDir: dist })
  const get = (p, ae) =>
    new Promise((resolve, reject) => {
      http
        .get({ port: srv.port, host: '127.0.0.1', path: p, headers: ae ? { 'Accept-Encoding': ae } : {} }, (res) => {
          const chunks = []
          res.on('data', (d) => chunks.push(d))
          res.on('end', () => resolve({ headers: res.headers, body: Buffer.concat(chunks) }))
        })
        .on('error', reject)
    })
  try {
    const br = await get('/assets/app.js', 'gzip, deflate, br')
    assert.equal(br.headers['content-encoding'], 'br')
    assert.equal(br.headers.vary, 'Accept-Encoding')
    assert.match(br.headers['cache-control'], /immutable/)
    assert.equal(zlib.brotliDecompressSync(br.body).toString(), big)
    assert.ok(br.body.length < big.length / 10)

    const gz = await get('/assets/app.js', 'gzip')
    assert.equal(gz.headers['content-encoding'], 'gzip')
    assert.equal(zlib.gunzipSync(gz.body).toString(), big)

    const plain = await get('/assets/app.js', 'identity')
    assert.equal(plain.headers['content-encoding'], undefined)
    assert.equal(plain.headers.vary, 'Accept-Encoding')
    assert.equal(plain.body.toString(), big)

    const tiny = await get('/assets/tiny.js', 'br')
    assert.equal(tiny.headers['content-encoding'], undefined)
    assert.equal(tiny.body.toString(), 'x()')

    // a changed file is compressed again (cache keyed by mtime/size)
    const next = big + 'console.log(2)\n'
    fs.writeFileSync(path.join(dist, 'assets', 'app.js'), next)
    fs.utimesSync(path.join(dist, 'assets', 'app.js'), new Date(), new Date(Date.now() + 5000))
    assert.equal(zlib.brotliDecompressSync((await get('/assets/app.js', 'br')).body).toString(), next)
  } finally {
    await srv.close()
    fs.rmSync(dist, { recursive: true, force: true })
  }
})

test('Accept-Encoding parsing', () => {
  assert.equal(pickEncoding('gzip, deflate, br'), 'br')
  assert.equal(pickEncoding('gzip'), 'gzip')
  assert.equal(pickEncoding('br;q=0, gzip;q=0.5'), 'gzip')
  assert.equal(pickEncoding('gzip;q=0'), null)
  assert.equal(pickEncoding('*'), 'gzip')
  assert.equal(pickEncoding(''), null)
  assert.equal(pickEncoding(undefined), null)
})

test('Google keys are not refetched on every request during an outage', async () => {
  let t = 1_000_000
  let calls = 0
  const verify = createGoogleVerifier({
    clientId: 'cid',
    now: () => t,
    fetchKeys: async () => {
      calls++
      throw new GoogleKeysError('down')
    },
  })
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1' })).toString('base64url')
  const token = `${header}.${Buffer.from('{}').toString('base64url')}.sig`
  for (let i = 0; i < 5; i++) await assert.rejects(verify(token), GoogleKeysError)
  assert.equal(calls, 1)
  t += 31_000
  await assert.rejects(verify(token), GoogleKeysError)
  assert.equal(calls, 2)
})
