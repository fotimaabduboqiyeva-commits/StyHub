// Input rules from API.md. Each *Error function returns an English message or null.
const USERNAME_RE = /^[a-z0-9._]{3,24}$/
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/
const CONTROL_RE = /[\u0000-\u001f\u007f]/
const CONTROL_EXCEPT_NEWLINE_RE = /[\u0000-\u0009\u000b-\u001f\u007f]/
const CONTROL_EXCEPT_TEXT_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/

export const PHOTO_MAX = 400_000

export const stripControl = (s) => s.replace(CONTROL_RE, '')
export const normalizeUsername = (v) => (typeof v === 'string' ? v.toLowerCase() : v)
const length = (s) => [...s].length

export function usernameError(u) {
  if (typeof u !== 'string' || u === '') return 'Username is required'
  if (!USERNAME_RE.test(u)) return 'Use 3 to 24 characters: letters a-z, digits, dot and underscore'
  if (u.startsWith('.') || u.endsWith('.')) return 'Username cannot start or end with a dot'
  if (u.includes('..')) return 'Username cannot contain two dots in a row'
  return null
}

export function passwordError(p) {
  if (typeof p !== 'string' || p === '') return 'Password is required'
  if (p.length < 8 || p.length > 72) return 'Password must be 8 to 72 characters'
  return null
}

export function displayNameError(v) {
  if (typeof v !== 'string') return 'Display name must be text'
  const t = v.trim()
  if (t.length === 0 || length(t) > 40) return 'Display name must be 1 to 40 characters'
  if (CONTROL_RE.test(t)) return 'Display name contains invalid characters'
  return null
}

export function bioError(v) {
  if (typeof v !== 'string') return 'Bio must be text'
  if (length(v.trim()) > 160) return 'Bio can be at most 160 characters'
  if (CONTROL_EXCEPT_NEWLINE_RE.test(v)) return 'Bio contains invalid characters'
  return null
}

export function photoError(v) {
  if (v === null) return null
  if (typeof v !== 'string') return 'Photo must be null or a data URL'
  if (v.length > PHOTO_MAX) return `Photo is too large (at most ${PHOTO_MAX} characters)`
  const m = PHOTO_RE.exec(v)
  if (!m || m[2].length % 4 !== 0) return 'Photo must be a jpeg, png or webp data URL'
  // The first bytes must really be that image type (the pattern alone would accept any base64).
  const head = Buffer.from(m[2].slice(0, 24), 'base64')
  const ok =
    m[1] === 'jpeg'
      ? head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
      : m[1] === 'png'
        ? head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47
        : head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP'
  return ok ? null : 'Photo content does not match its image type'
}

export function messageError(v) {
  if (typeof v !== 'string') return 'Text is required'
  const t = v.trim()
  if (t.length === 0 || t.length > 2000) return 'Text must be 1 to 2000 characters'
  if (CONTROL_EXCEPT_TEXT_RE.test(t)) return 'Text contains invalid characters'
  return null
}
