export const THEME_KEY = 'stylehub:theme:v1'
export const LANG_KEY = 'stylehub:lang:v1'
export const PALETTE_KEY = 'stylehub:palette:v1'
export const CATEGORIES_KEY = 'stylehub:categories-collapsed:v1'

export function readStorage(key) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value)
    return true
  } catch {
    // Private mode or quota exceeded: the app keeps working in memory.
    return false
  }
}

export function readJSON(key) {
  const raw = readStorage(key)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function removeStorage(key) {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Nothing to remove when storage is unavailable.
  }
}
