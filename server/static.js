// Serves the built web app from dist/ with an SPA fallback to index.html.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { promisify } from 'node:util'
import { sendJson, errorBody, E } from './http-utils.js'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.map': 'application/json; charset=utf-8',
}

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.webmanifest', '.map'])
const MIN_COMPRESS_BYTES = 1024
const MAX_COMPRESS_BYTES = 20 * 1024 * 1024 // bigger files are streamed as they are (no memory blow-up)
const brotli = promisify(zlib.brotliCompress)
const gzip = promisify(zlib.gzip)

// Picks 'br' or 'gzip' from Accept-Encoding (q=0 means "not acceptable"), or null.
export function pickEncoding(header) {
  if (typeof header !== 'string' || header === '') return null
  const ok = new Set()
  for (const part of header.toLowerCase().split(',')) {
    const [name, ...params] = part.trim().split(';')
    const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='))
    if (q && !(Number(q.slice(2)) > 0)) continue
    ok.add(name.trim())
  }
  if (ok.has('br')) return 'br'
  if (ok.has('gzip') || ok.has('*')) return 'gzip'
  return null
}

export function contentSecurityPolicy(scriptHashes = [], google = false) {
  const scripts = ["'self'", ...scriptHashes.map((h) => `'sha256-${h}'`), ...(google ? ['https://accounts.google.com/gsi/client'] : [])].join(' ')
  return [
    "default-src 'self'",
    `script-src ${scripts}`,
    `style-src 'self' 'unsafe-inline'${google ? ' https://accounts.google.com/gsi/style' : ''}`,
    "img-src 'self' data: blob: https://images.unsplash.com https://api.openverse.org",
    "font-src 'self' data:",
    `connect-src 'self' https://images.unsplash.com${google ? ' https://accounts.google.com/gsi/' : ''}`,
    ...(google ? ['frame-src https://accounts.google.com/gsi/'] : []),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export function createStaticHandler(distDir, google = false) {
  const root = path.resolve(distDir)
  let indexCache = null // { mtimeMs, buf, csp }
  // Compressed copies, made once per file version: path -> { mtimeMs, size, br: Promise<Buffer>, gzip: Promise<Buffer> }
  const compressed = new Map()

  function compressedCopy(file, st, encoding, read) {
    let entry = compressed.get(file)
    if (!entry || entry.mtimeMs !== st.mtimeMs || entry.size !== st.size) {
      entry = { mtimeMs: st.mtimeMs, size: st.size }
      compressed.set(file, entry)
    }
    entry[encoding] ??= Promise.resolve()
      .then(read)
      .then((buf) =>
        encoding === 'br'
          ? brotli(buf, {
              params: {
                [zlib.constants.BROTLI_PARAM_QUALITY]: 9,
                [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length,
                [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
              },
            })
          : gzip(buf, { level: 9 }),
      )
    // A failure is not cached: the next request tries again (and this one falls back to the plain file).
    entry[encoding].catch(() => {
      if (compressed.get(file) === entry) delete entry[encoding]
    })
    return entry[encoding]
  }

  // Sends a compressed copy when the client accepts one and the type is worth it; returns false otherwise.
  async function trySendCompressed(req, res, file, st, type, headers, read) {
    const ext = path.extname(file).toLowerCase()
    if (!COMPRESSIBLE.has(ext) || st.size < MIN_COMPRESS_BYTES || st.size > MAX_COMPRESS_BYTES) return false
    const encoding = pickEncoding(req.headers['accept-encoding'])
    if (!encoding) {
      headers.Vary = 'Accept-Encoding'
      return false
    }
    let body
    try {
      body = await compressedCopy(file, st, encoding, read)
    } catch {
      headers.Vary = 'Accept-Encoding'
      return false
    }
    if (res.destroyed) return true
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length, 'Content-Encoding': encoding, Vary: 'Accept-Encoding', ...headers })
    res.end(req.method === 'HEAD' ? undefined : body)
    return true
  }

  function loadIndex() {
    const file = path.join(root, 'index.html')
    let st
    try {
      st = fs.statSync(file)
    } catch {
      return null
    }
    if (!st.isFile()) return null
    if (indexCache?.mtimeMs === st.mtimeMs) return indexCache
    const buf = fs.readFileSync(file)
    // The page has a small inline script (theme before first paint): allow exactly that script by its hash.
    const html = buf.toString('utf8')
    const hashes = []
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
      hashes.push(crypto.createHash('sha256').update(m[1], 'utf8').digest('base64'))
    }
    indexCache = { mtimeMs: st.mtimeMs, buf, csp: contentSecurityPolicy(hashes, google) }
    return indexCache
  }

  async function sendBuffer(req, res, buf, type, headers, file, st) {
    if (await trySendCompressed(req, res, file, st, type, headers, () => buf)) return
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': buf.length, ...headers })
    res.end(req.method === 'HEAD' ? undefined : buf)
  }

  return async function serve(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 404, errorBody(E.notFound()))
      return
    }
    const index = loadIndex()
    if (!index) {
      sendJson(res, 404, errorBody(E.notFound('The web app is not built (run: npm run build)')))
      return
    }
    let decoded
    try {
      decoded = decodeURIComponent(pathname)
    } catch {
      sendJson(res, 400, errorBody(E.validation({}, 'Bad path')))
      return
    }
    const segments = decoded.split('/').filter(Boolean)
    const unsafe = decoded.includes('\0') || segments.some((s) => s === '..' || s.startsWith('.') || s.includes('\\'))
    if (!unsafe && segments.length > 0) {
      const file = path.resolve(root, ...segments)
      let st = null
      if (file.startsWith(root + path.sep)) {
        try {
          st = fs.statSync(file)
        } catch {
          st = null
        }
      }
      if (st?.isFile()) {
        const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'
        const immutable = segments[0] === 'assets'
        const headers = { 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' }
        if (await trySendCompressed(req, res, file, st, type, headers, () => fs.promises.readFile(file))) return
        res.writeHead(200, {
          'Content-Type': type,
          'Content-Length': st.size,
          ...headers,
        })
        if (req.method === 'HEAD') res.end()
        else {
          const stream = fs.createReadStream(file)
          stream.on('error', () => res.destroy())
          stream.pipe(res)
        }
        return
      }
    }
    await sendBuffer(
      req,
      res,
      index.buf,
      TYPES['.html'],
      { 'Cache-Control': 'no-cache', 'Content-Security-Policy': index.csp },
      path.join(root, 'index.html'),
      { mtimeMs: index.mtimeMs, size: index.buf.length },
    )
  }
}
