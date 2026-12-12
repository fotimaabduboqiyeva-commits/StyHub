// Searches openly licensed pictures on the internet through Openverse (free, no API key).
// Anonymous limits: 20 results per page, about 100 requests a minute and 1000 a day.
import { toEnglish } from './translateQuery.js'
import { registerWebImage } from '../data/webImages.js'

const ENDPOINT = 'https://api.openverse.org/v1/images/'
const PAGE_SIZE = 20
const MAX_PAGES = 12 // Anonymous requests cannot go further.
const cache = new Map()

const isWebUrl = (value) => typeof value === 'string' && value.startsWith('https://')

/** An API result as an app image, or null when it cannot be shown safely. */
const toImage = (result) =>
  registerWebImage({
    id: `ov-${result.id}`,
    title: result.title,
    creator: result.creator,
    license: ['CC', result.license, result.license_version].filter(Boolean).join(' ').toUpperCase(),
    thumbnail: result.thumbnail,
    // Only secure links are followed.
    page: [result.foreign_landing_url, result.url].find(isWebUrl),
    ratio: result.height / result.width,
  })

/** Resolves to { items, hasMore }. Rejects with `rateLimited` set when the limit is reached. */
export async function searchWeb(query, page, signal) {
  const q = toEnglish(query)
  const key = `${q.toLowerCase()}|${page}`
  if (cache.has(key)) return cache.get(key)

  const params = new URLSearchParams({ q, page: String(page), page_size: String(PAGE_SIZE), mature: 'false' })
  const response = await fetch(`${ENDPOINT}?${params}`, { signal })
  if (!response.ok) {
    const failure = new Error(`Image search failed (${response.status})`)
    failure.rateLimited = response.status === 429
    throw failure
  }
  const data = await response.json()
  const value = {
    items: (data.results || []).map(toImage).filter(Boolean),
    hasMore: page < Math.min(data.page_count || 1, MAX_PAGES),
  }
  cache.set(key, value)
  return value
}

/** One picture by its app id, for links opened after a reload or shared with someone. */
export async function fetchWebImage(id, signal) {
  const response = await fetch(`${ENDPOINT}${encodeURIComponent(id.slice(3))}/`, { signal })
  if (!response.ok) throw new Error(`Image not found (${response.status})`)
  return toImage(await response.json())
}
