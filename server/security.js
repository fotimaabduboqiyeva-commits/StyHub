// Passwords, tokens and rate limiting.
import crypto from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(crypto.scrypt)

const N = 16384
const R = 8
const P = 1
const KEY_LENGTH = 64
const MAXMEM = 64 * 1024 * 1024

// Stored format: scrypt$N$r$p$saltBase64$hashBase64 (parameters travel with the hash, so they can be raised later).
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16)
  const key = await scrypt(password, salt, KEY_LENGTH, { N, r: R, p: P, maxmem: MAXMEM })
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$')
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const n = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  if (!Number.isInteger(n) || n < 1024 || n > 65536 || (n & (n - 1)) !== 0) return false
  if (!Number.isInteger(r) || r < 1 || r > 16 || !Number.isInteger(p) || p < 1 || p > 4) return false
  const salt = Buffer.from(parts[4], 'base64')
  const expected = Buffer.from(parts[5], 'base64')
  if (expected.length === 0) return false
  const actual = await scrypt(password, salt, expected.length, { N: n, r, p, maxmem: MAXMEM })
  return crypto.timingSafeEqual(actual, expected)
}

let dummyHash = null
// Unknown username: do the same amount of work as for a real one so timing does not reveal accounts.
export async function verifyDummy(password) {
  dummyHash ??= await hashPassword(crypto.randomBytes(16).toString('hex'))
  await verifyPassword(password, dummyHash)
  return false
}

export const newToken = () => crypto.randomBytes(32).toString('base64url')
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')

// Sliding-window limiter: at most `max` hits within `windowMs` for a key.
export class RateLimiter {
  constructor({ max, windowMs }) {
    this.max = max
    this.windowMs = windowMs
    this.hits = new Map()
  }

  #fresh(key, now) {
    const list = this.hits.get(key)
    if (!list) return null
    while (list.length && list[0] <= now - this.windowMs) list.shift()
    if (!list.length) {
      this.hits.delete(key)
      return null
    }
    return list
  }

  // Seconds to wait before the key may try again, or 0 when allowed.
  retryAfter(key) {
    const now = Date.now()
    const list = this.#fresh(key, now)
    if (!list || list.length < this.max) return 0
    return Math.max(1, Math.ceil((list[0] + this.windowMs - now) / 1000))
  }

  hit(key) {
    const now = Date.now()
    let list = this.#fresh(key, now)
    if (!list) {
      list = []
      this.hits.set(key, list)
      if (this.hits.size > 100000) this.hits.delete(this.hits.keys().next().value)
    }
    list.push(now)
    if (list.length > this.max) list.shift()
  }

  // Takes back the most recent hit (a slot reserved before an async check that turned out fine).
  undo(key) {
    const list = this.hits.get(key)
    if (!list) return
    list.pop()
    if (!list.length) this.hits.delete(key)
  }

  reset(key) {
    this.hits.delete(key)
  }

  sweep() {
    const now = Date.now()
    for (const key of [...this.hits.keys()]) this.#fresh(key, now)
  }
}
