// Framework-free translation helpers, usable from React, plain modules and Node scripts.
import en from './en.js'
import ru from './ru.js'
import uz from './uz.js'

export const DICTIONARIES = { en, ru, uz }
export const FALLBACK = 'en'

/** Every language is listed under its own name. The inline script in index.html knows these codes too. */
export const LANGUAGES = [
  { code: 'uz', name: 'Özbekça' },
  { code: 'ru', name: 'Русский' },
  { code: 'en', name: 'English' },
]

export const isLanguage = (code) => LANGUAGES.some((l) => l.code === code)

/** A saved choice wins; otherwise the browser's language when it is supported, else English. */
export function resolveLanguage(stored, browser) {
  if (isLanguage(stored)) return stored
  const preferred = String(browser || '').toLowerCase().split('-')[0]
  return isLanguage(preferred) ? preferred : FALLBACK
}

const pluralRules = new Map()

export function pluralCategory(lang, count) {
  // Not every browser ships Uzbek data, and a missing locale would borrow the system's rules.
  if (lang === 'uz') return count === 1 ? 'one' : 'other'
  if (!pluralRules.has(lang)) pluralRules.set(lang, new Intl.PluralRules(lang))
  return pluralRules.get(lang).select(count)
}

// Uzbek writes numbers like Russian (space between thousands, decimal comma).
const NUMBER_LOCALES = { en: 'en', ru: 'ru', uz: 'ru' }

export const formatNumber = (lang, value) =>
  new Intl.NumberFormat(NUMBER_LOCALES[lang] || FALLBACK, { maximumFractionDigits: 1 }).format(value)

export const PLACEHOLDER = /\{(\w+)\}/g

/** Missing keys fall back to English. Numbers in `params` are formatted for the language. */
export function translate(lang, key, params) {
  let source = DICTIONARIES[lang]?.[key] === undefined ? FALLBACK : lang
  let entry = DICTIONARIES[source][key]
  if (entry === undefined) return key
  if (typeof entry !== 'string') entry = entry[pluralCategory(source, params?.count ?? 0)] ?? entry.other
  if (!params) return entry
  return entry.replace(PLACEHOLDER, (whole, name) => {
    if (!(name in params)) return whole
    return typeof params[name] === 'number' ? formatNumber(lang, params[name]) : String(params[name])
  })
}

/**
 * A translation to be resolved when it is rendered, so toasts and dialogs that are
 * already on screen follow a change of language.
 */
export const msg = (key, params) => ({ i18n: key, params })

export function formatCount(lang, n) {
  if (n < 1000) return formatNumber(lang, n)
  return translate(lang, 'number.thousands', { value: formatNumber(lang, n / 1000) })
}

const TIME_UNITS = [
  [31_536_000, 'year'],
  [2_592_000, 'month'],
  [604_800, 'week'],
  [86_400, 'day'],
  [3_600, 'hour'],
  [60, 'minute'],
]

export function formatTimeAgo(lang, timestamp, now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000))
  if (seconds < 60) return translate(lang, 'time.justNow')
  const [size, unit] = TIME_UNITS.find(([s]) => seconds >= s)
  return translate(lang, `time.${unit}`, { count: Math.floor(seconds / size) })
}

export function formatList(lang, items) {
  if (lang !== 'uz') return new Intl.ListFormat(lang).format(items)
  if (items.length < 2) return items.join('')
  return `${items.slice(0, -1).join(', ')} va ${items[items.length - 1]}`
}

export const categoryName = (lang, slug) => translate(lang, `category.${slug}.name`)
