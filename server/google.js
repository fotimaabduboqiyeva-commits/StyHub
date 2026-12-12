// Verifies Google Identity Services ID tokens with node:crypto only (RS256 against Google's published keys).
import crypto from 'node:crypto'

export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com'])
const SKEW_S = 60
const MIN_REFETCH_MS = 60_000
const DEFAULT_MAX_AGE_MS = 5 * 60_000
const FAILURE_BACKOFF_MS = 30_000 // after a failed fetch, do not hit Google again for this long

// The token is not valid (bad signature, wrong audience, expired ...).
export class GoogleTokenError extends Error {}
// Google's keys could not be loaded (network): not the caller's fault.
export class GoogleKeysError extends Error {}

// Real key fetcher: returns { keys: [jwk, ...], maxAgeMs }.
export async function fetchGoogleKeys() {
  let res
  try {
    res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(5000) })
  } catch (err) {
    throw new GoogleKeysError(`Could not load Google keys: ${err.message}`)
  }
  if (!res.ok) throw new GoogleKeysError(`Could not load Google keys: HTTP ${res.status}`)
  const body = await res.json()
  const m = /max-age=(\d+)/i.exec(res.headers.get('cache-control') ?? '')
  return { keys: body.keys ?? [], maxAgeMs: m ? Number(m[1]) * 1000 : DEFAULT_MAX_AGE_MS }
}

const b64urlJson = (part) => {
  try {
    const value = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

export function createGoogleVerifier({ clientId, fetchKeys = fetchGoogleKeys, now = Date.now }) {
  let cache = { keys: new Map(), expiresAt: 0 }
  let lastFetch = 0
  let failedAt = null // time of the last failed fetch (negative cache during an outage)
  let pending = null // one fetch at a time: concurrent callers share it

  function refresh() {
    if (failedAt !== null && now() - failedAt < FAILURE_BACKOFF_MS) {
      return Promise.reject(new GoogleKeysError('Could not load Google keys (recent failure, retrying later)'))
    }
    pending ??= load().finally(() => {
      pending = null
    })
    return pending
  }

  async function load() {
    lastFetch = now()
    let result
    try {
      result = await fetchKeys()
    } catch (err) {
      failedAt = now()
      throw err
    }
    failedAt = null
    const { keys, maxAgeMs } = result
    const map = new Map()
    for (const jwk of keys ?? []) {
      if (!jwk || jwk.kty !== 'RSA' || typeof jwk.kid !== 'string') continue
      try {
        map.set(jwk.kid, crypto.createPublicKey({ key: jwk, format: 'jwk' }))
      } catch {
        /* skip a malformed key */
      }
    }
    cache = { keys: map, expiresAt: now() + (maxAgeMs ?? DEFAULT_MAX_AGE_MS) }
  }

  async function keyFor(kid) {
    if (now() >= cache.expiresAt) await refresh()
    let key = cache.keys.get(kid)
    // Unknown kid: Google may have rotated keys. Refetch, but not more than once a minute.
    if (!key && now() - lastFetch >= MIN_REFETCH_MS) {
      await refresh()
      key = cache.keys.get(kid)
    }
    return key ?? null
  }

  // Returns { sub, email, name } or throws GoogleTokenError / GoogleKeysError.
  return async function verify(credential) {
    if (typeof credential !== 'string' || credential.length > 4096) throw new GoogleTokenError('bad token')
    const parts = credential.split('.')
    if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) throw new GoogleTokenError('bad token shape')
    const header = b64urlJson(parts[0])
    const claims = b64urlJson(parts[1])
    if (!header || !claims) throw new GoogleTokenError('bad token encoding')
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new GoogleTokenError('bad algorithm')

    const key = await keyFor(header.kid)
    if (!key) throw new GoogleTokenError('unknown key')
    const valid = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'))
    if (!valid) throw new GoogleTokenError('bad signature')

    const nowS = Math.floor(now() / 1000)
    if (!ISSUERS.has(claims.iss)) throw new GoogleTokenError('bad issuer')
    if (typeof claims.aud !== 'string' || claims.aud !== clientId) throw new GoogleTokenError('bad audience')
    if (typeof claims.exp !== 'number' || claims.exp <= nowS) throw new GoogleTokenError('expired')
    if (typeof claims.iat !== 'number' || claims.iat > nowS + SKEW_S) throw new GoogleTokenError('issued in the future')
    if (claims.email_verified !== true && claims.email_verified !== 'true') throw new GoogleTokenError('e-mail not verified')
    if (typeof claims.sub !== 'string' || claims.sub === '' || claims.sub.length > 255) throw new GoogleTokenError('no subject')
    if (typeof claims.email !== 'string' || !claims.email.includes('@') || claims.email.length > 320) throw new GoogleTokenError('no e-mail')
    return { sub: claims.sub, email: claims.email, name: typeof claims.name === 'string' ? claims.name : '' }
  }
}
