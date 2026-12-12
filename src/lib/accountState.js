// Per-account persistence of the user's data: a local cache plus a debounced upload to the server.
import { api, ApiError } from './api.js'
import { readJSON, readStorage, removeStorage, writeStorage } from './storage.js'

const cacheKey = (userId) => `stylehub:data:v2:${userId}`
const LEGACY_KEY = 'stylehub:data:v1'
const LEGACY_DONE_KEY = 'stylehub:legacy-imported:v1'

/** What was stored for this account on this browser: { state, dirty } or null. */
export function readCache(userId) {
  const raw = readJSON(cacheKey(userId))
  return raw && typeof raw === 'object' && raw.state ? { state: raw.state, dirty: Boolean(raw.dirty) } : null
}

/** `serialized` is the JSON text of the state. */
export const writeCache = (userId, serialized, dirty) =>
  writeStorage(cacheKey(userId), `{"dirty":${dirty ? 'true' : 'false'},"state":${serialized}}`)

export const clearCache = (userId) => removeStorage(cacheKey(userId))
export { cacheKey }

/** Which followers the account already saw in the bell. */
export const seenFollowersKey = (userId) => `stylehub:seen-followers:v1:${userId}`

/** Forgets everything this browser keeps for the account (used on logout). */
export function clearAccountData(userId) {
  clearCache(userId)
  removeStorage(seenFollowersKey(userId))
}

/** The data of the pre-account version of the app, or null. */
export const readLegacy = () => readJSON(LEGACY_KEY)
export const legacyHandled = () => readStorage(LEGACY_DONE_KEY) === '1'
export const markLegacyHandled = () => writeStorage(LEGACY_DONE_KEY, '1')

// Lets the logout flow upload what is still waiting before the session ends.
let flusher = null
export const registerFlusher = (fn) => {
  flusher = fn
  return () => {
    if (flusher === fn) flusher = null
  }
}
export const flushPendingState = () => (flusher ? flusher() : Promise.resolve())

const DEBOUNCE_MS = 1500
const KEEPALIVE_LIMIT = 60_000

/**
 * Uploads the state with PUT /api/me/state. Last write wins. Failed uploads are retried
 * with a growing delay; nothing is lost because the cache stays marked as dirty.
 */
export class StateSync {
  constructor({ getSerialized, onSaved }) {
    this.getSerialized = getSerialized
    this.onSaved = onSaved
    this.ready = false
    this.dirty = false
    this.version = 0
    this.inflight = false
    this.again = false
    this.failures = 0
    this.timer = 0
    this.disposed = false
  }

  setReady() {
    this.ready = true
    if (this.dirty) this.schedule()
  }

  markDirty() {
    this.dirty = true
    this.version += 1
    this.schedule()
  }

  schedule(delay = DEBOUNCE_MS) {
    window.clearTimeout(this.timer)
    if (this.disposed || !this.ready || !this.dirty) return
    this.timer = window.setTimeout(() => this.flush(), delay)
  }

  /** Resolves when the upload attempt ended (successfully or not). */
  async flush(keepalive = false) {
    window.clearTimeout(this.timer)
    if (this.disposed || !this.ready || !this.dirty) return
    if (this.inflight) {
      this.again = true
      return
    }
    const serialized = this.getSerialized()
    const version = this.version
    this.inflight = true
    try {
      await api('/me/state', {
        method: 'PUT',
        body: `{"state":${serialized}}`,
        keepalive: keepalive && serialized.length < KEEPALIVE_LIMIT,
      })
      this.failures = 0
      this.inflight = false
      if (version === this.version && !this.again) {
        this.dirty = false
        this.onSaved(serialized)
      } else {
        this.again = false
        this.schedule(0)
      }
    } catch (error) {
      this.inflight = false
      this.again = false
      if (this.disposed || (error instanceof ApiError && error.status === 401)) return
      this.failures += 1
      this.schedule(Math.min(60_000, 3000 * 2 ** (this.failures - 1)))
    }
  }

  dispose() {
    this.disposed = true
    window.clearTimeout(this.timer)
  }
}
