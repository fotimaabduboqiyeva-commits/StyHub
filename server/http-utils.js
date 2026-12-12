// Small HTTP helpers: errors, JSON replies, cookies, body reading.

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fields = extra.fields
    this.headers = extra.headers
    this.closeConnection = extra.closeConnection === true
  }
}

export const E = {
  validation: (fields, message = 'Some fields are not valid') => new HttpError(400, 'validation', message, { fields }),
  unauthorized: () => new HttpError(401, 'unauthorized', 'You need to log in'),
  forbidden: (message = 'You are not allowed to do this') => new HttpError(403, 'forbidden', message),
  blocked: () => new HttpError(403, 'blocked', 'This account is blocked'),
  notFound: (message = 'Not found') => new HttpError(404, 'not_found', message),
  usernameTaken: () => new HttpError(409, 'username_taken', 'This username is already taken', { fields: { username: 'This username is already taken' } }),
  invalidCredentials: () => new HttpError(401, 'invalid_credentials', 'Wrong username or password'),
  tooMany: (seconds) =>
    new HttpError(429, 'too_many_attempts', 'Too many attempts, try again later', { headers: { 'Retry-After': String(seconds) } }),
  tooLarge: (closeConnection = false) => new HttpError(413, 'payload_too_large', 'Request body is too large', { closeConnection }),
  conflict: (message = 'Conflict') => new HttpError(409, 'conflict', message),
  lastAdmin: () => new HttpError(409, 'last_admin', 'There must always be at least one active administrator'),
  googleInvalid: () => new HttpError(401, 'google_invalid', 'The Google sign-in could not be verified'),
  googleUnavailable: () => new HttpError(404, 'google_unavailable', 'Google sign-in is not available'),
  selfAction: () => new HttpError(400, 'self_action', 'You cannot do this to yourself'),
}

export function errorBody(err) {
  const error = { code: err.code, message: err.message }
  if (err.fields && err.code === 'validation') error.fields = err.fields
  return { error }
}

export function parseCookies(header) {
  const out = Object.create(null)
  if (typeof header !== 'string') return out
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    const k = part.slice(0, i).trim()
    if (k && !(k in out)) out[k] = part.slice(i + 1).trim()
  }
  return out
}

// Reads the whole body up to `limit` bytes. A larger body is drained (so the client can still read our 413) and
// then rejected; an absurdly large one makes us close the connection.
export function readBody(req, res, limit) {
  return new Promise((resolve, reject) => {
    const hardCap = limit * 2 + 65536
    const declared = Number(req.headers['content-length'])
    if (Number.isFinite(declared) && declared > hardCap) {
      reject(E.tooLarge(true))
      return
    }
    const chunks = []
    let size = 0
    let tooLarge = false
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > hardCap) {
        req.removeAllListeners('data')
        reject(E.tooLarge(true))
        return
      }
      if (size > limit) tooLarge = true
      if (!tooLarge) chunks.push(chunk)
    })
    req.on('end', () => (tooLarge ? reject(E.tooLarge()) : resolve(Buffer.concat(chunks))))
    req.on('error', reject)
    req.on('aborted', () => reject(new HttpError(400, 'validation', 'Request aborted')))
  })
}

export function sendJson(res, status, body, headers = {}) {
  const payload = status === 204 || body === undefined ? null : Buffer.from(JSON.stringify(body))
  const h = { ...headers }
  if (payload) {
    h['Content-Type'] = 'application/json; charset=utf-8'
    h['Content-Length'] = payload.length
  }
  res.writeHead(status, h)
  res.end(payload)
}

export function clampInt(value, { name, def, min, max, clamp = false }) {
  if (value === null || value === undefined || value === '') return def
  if (!/^-?\d{1,9}$/.test(value)) throw E.validation({ [name]: `${name} must be an integer` })
  let n = Number(value)
  if (n < min) {
    if (clamp) n = min
    else throw E.validation({ [name]: `${name} must be at least ${min}` })
  }
  if (n > max) n = max
  return n
}

export function paging(query, { defLimit = 20, maxLimit = 50 } = {}) {
  return {
    limit: clampInt(query.get('limit'), { name: 'limit', def: defLimit, min: 1, max: maxLimit }),
    offset: clampInt(query.get('offset'), { name: 'offset', def: 0, min: 0, max: 1_000_000 }),
  }
}
