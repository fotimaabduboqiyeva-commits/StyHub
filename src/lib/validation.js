// Mirrors the server's rules (API.md) so mistakes are caught before a request is sent.
// Problems are translation keys, so a message on screen follows the active language.
export const USERNAME_PATTERN = /^[a-z0-9._]{3,24}$/
export const LIMITS = { usernameMin: 3, usernameMax: 24, passwordMin: 8, passwordMax: 72, displayName: 40, bio: 160, message: 2000 }

export const normalizeUsername = (value) => value.trim().toLowerCase()

export function usernameProblem(value) {
  const name = normalizeUsername(value)
  if (!name) return 'auth.username.required'
  if (name.length < LIMITS.usernameMin || name.length > LIMITS.usernameMax) return 'auth.username.length'
  if (!USERNAME_PATTERN.test(name)) return 'auth.username.chars'
  if (name.startsWith('.') || name.endsWith('.') || name.includes('..')) return 'auth.username.dots'
  return ''
}

export function passwordProblem(value) {
  if (!value) return 'auth.password.required'
  if (value.length < LIMITS.passwordMin) return 'auth.password.short'
  if (value.length > LIMITS.passwordMax) return 'auth.password.long'
  return ''
}

export const displayNameProblem = (value, required = false) => {
  const name = value.trim()
  if (!name) return required ? 'auth.displayName.required' : ''
  return name.length > LIMITS.displayName ? 'auth.displayName.long' : ''
}

/** Known error codes have a text; anything else falls back to a generic one. */
const KNOWN_ERRORS = new Set([
  'validation',
  'unauthorized',
  'forbidden',
  'blocked',
  'not_found',
  'username_taken',
  'invalid_credentials',
  'too_many_attempts',
  'payload_too_large',
  'conflict',
  'last_admin',
  'self_action',
  'server_error',
  'network',
  'google_invalid',
  'google_unavailable',
])

/** The translation key for the text of an ApiError (or any error). */
export const errorKey = (error) => `account.error.${KNOWN_ERRORS.has(error?.code) ? error.code : 'unknown'}`
