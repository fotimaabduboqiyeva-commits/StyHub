// Dates and times written with numbers only, so every language reads them the same way
// (the Uzbek month names of the browser may not use the 2026 alphabet).
const LOCALES = { en: 'en-GB', ru: 'ru-RU', uz: 'ru-RU' }
const locale = (lang) => LOCALES[lang] || LOCALES.en

const cache = new Map()
function formatter(lang, options, name) {
  const key = `${lang}:${name}`
  if (!cache.has(key)) cache.set(key, new Intl.DateTimeFormat(locale(lang), options))
  return cache.get(key)
}

const valid = (iso) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

/** 14:05 */
export const formatClock = (lang, iso) => {
  const date = valid(iso)
  return date ? formatter(lang, { hour: '2-digit', minute: '2-digit', hour12: false }, 'clock').format(date) : ''
}

/** 01.12.2026 */
export const formatDate = (lang, iso) => {
  const date = valid(iso)
  return date ? formatter(lang, { day: '2-digit', month: '2-digit', year: 'numeric' }, 'date').format(date) : ''
}

/** 01.12.2026 14:05 */
export const formatDateTime = (lang, iso) => {
  const date = valid(iso)
  return date ? `${formatDate(lang, iso)} ${formatClock(lang, iso)}` : ''
}

/** A key for the local calendar day of a timestamp. */
export const dayKey = (iso) => {
  const date = valid(iso)
  return date ? `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}` : ''
}

/** 0 for today, 1 for yesterday, otherwise a larger number (or null for an unreadable date). */
export function daysAgo(iso, now = new Date()) {
  const date = valid(iso)
  if (!date) return null
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.round((start(now) - start(date)) / 86_400_000)
}

/** ISO text -> epoch milliseconds (0 when unreadable). */
export const toMillis = (iso) => valid(iso)?.getTime() ?? 0
