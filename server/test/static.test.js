import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import net from 'node:net'
import { startTestServer, Client } from '../test-helpers.js'

const INLINE = ";(function(){document.documentElement.className='x'})()"
const INDEX = `<!doctype html><html><head><title>t</title><script>${INLINE}</script></head><body><div id="root"></div><script type="module" src="./assets/app-abc.js"></script></body></html>`

let srv
let dist
before(async () => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'stylehub-dist-'))
  fs.mkdirSync(path.join(dist, 'assets'))
  fs.writeFileSync(path.join(dist, 'index.html'), INDEX)
  fs.writeFileSync(path.join(dist, 'assets', 'app-abc.js'), 'console.log(1)')
  fs.writeFileSync(path.join(dist, 'assets', 'style.css'), 'a{}')
  fs.writeFileSync(path.join(dist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
  fs.writeFileSync(path.join(dist, '.secret'), 'hidden')
  fs.writeFileSync(path.join(path.dirname(dist), 'outside-secret.txt'), 'top secret')
  srv = await startTestServer({ distDir: dist })
})
after(async () => {
  await srv.close()
  fs.rmSync(dist, { recursive: true, force: true })
  fs.rmSync(path.join(path.dirname(dist), 'outside-secret.txt'), { force: true })
})

test('serves files with types and cache headers', async () => {
  const c = srv.client()
  const js = await c.get('/assets/app-abc.js')
  assert.equal(js.status, 200)
  assert.match(js.headers.get('content-type'), /javascript/)
  assert.match(js.headers.get('cache-control'), /immutable/)
  assert.equal(js.text, 'console.log(1)')
  assert.match((await c.get('/assets/style.css')).headers.get('content-type'), /text\/css/)
  assert.equal((await c.get('/favicon.svg')).headers.get('content-type'), 'image/svg+xml')
  assert.equal((await c.get('/assets/app-abc.js')).headers.get('x-content-type-options'), 'nosniff')
})

test('index and SPA fallback for any other GET', async () => {
  const c = srv.client()
  for (const url of ['/', '/index.html', '/explore', '/some/deep/path?x=1', '/assets/missing.js']) {
    const r = await c.get(url)
    assert.equal(r.status, 200, url)
    assert.match(r.headers.get('content-type'), /text\/html/)
    assert.equal(r.text, INDEX)
    assert.equal(r.headers.get('cache-control'), 'no-cache')
  }
})

test('CSP for the page allows exactly the inline theme script by hash', async () => {
  const r = await srv.client().get('/')
  const csp = r.headers.get('content-security-policy')
  const hash = crypto.createHash('sha256').update(INLINE, 'utf8').digest('base64')
  assert.ok(csp.includes(`'sha256-${hash}'`), csp)
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/)
  assert.match(csp, /frame-ancestors 'none'/)
  assert.equal(r.headers.get('x-frame-options'), 'DENY')
})

test('no path traversal and no dotfiles', async () => {
  const c = srv.client()
  assert.equal((await c.get('/.secret')).text, INDEX)
  assert.equal((await c.get('/%2e%2e/outside-secret.txt')).text, INDEX)
  assert.equal((await c.get('/assets/%2e%2e/%2e%2e/outside-secret.txt')).text, INDEX)
  assert.equal((await c.get('/assets/..%2f..%2foutside-secret.txt')).text, INDEX)
  // a raw (un-normalised) request line, which fetch would clean up
  const raw = await new Promise((resolve) => {
    const s = net.connect(srv.port, '127.0.0.1', () => s.write('GET /assets/../../outside-secret.txt HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'))
    let data = ''
    s.on('data', (d) => (data += d))
    s.on('close', () => resolve(data))
  })
  assert.ok(!raw.includes('top secret'))
  assert.equal((await c.get('/%E0%A4%A')).status, 400)
})

test('API paths are never answered with the page, and other methods on static paths are refused', async () => {
  const c = srv.client()
  const r = await c.get('/api/unknown')
  assert.equal(r.status, 404)
  assert.equal(r.json.error.code, 'not_found')
  const post = await c.post('/explore', {})
  assert.equal(post.status, 404)
  const head = await c.request('HEAD', '/')
  assert.equal(head.status, 200)
  assert.equal(head.text, '')
})

test('without dist/ the API still works and pages answer 404', async () => {
  const s = await startTestServer() // distDir points at a folder that does not exist
  try {
    const r = await new Client(s.url).get('/')
    assert.equal(r.status, 404)
    assert.equal(r.json.error.code, 'not_found')
    assert.equal((await new Client(s.url).get('/api/health')).status, 200)
  } finally {
    await s.close()
  }
})
