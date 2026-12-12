import { IMAGES, TRENDING_TERMS } from '../data/library.js'
import { CATEGORIES } from '../data/categories.js'
import { AUTHORS } from '../data/authors.js'
import { categoryName, FALLBACK } from '../i18n/core.js'
import { simplify, translateWord } from './translateQuery.js'

// Accent- and case-insensitive text so "crepes" finds "crêpes".
export const normalize = simplify

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Matches at the start of a word in any script, so Cyrillic text behaves like Latin.
const wordStart = (s) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(s)}`, 'u')
// A translated word must match completely (or its plural), so "car" does not find "caramel".
const wholeWord = (s) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(s)}(s|es)?($|[^\\p{L}\\p{N}])`, 'u')

const INDEX =IMAGES.map((image) => ({
  image,
  fields: [
    [normalize(image.title), 6],
    [normalize(image.tags.join(' , ')), 5],
    [normalize(image.categoryName), 4],
    [normalize(`${image.author.name} ${image.author.handle}`), 4],
    [normalize(image.description), 1],
  ],
}))

/**
 * Every word of the query must start a word somewhere in the image's text. Content is English;
 * category names also match in the active language.
 */
export function searchImages(query, lang = FALLBACK) {
  const tokens = normalize(query).split(/\s+/).filter(Boolean)
  if (!tokens.length) return []
  // A listed Uzbek or Russian word also matches its English form.
  const matchers = query
    .trim()
    .split(/\s+/)
    .filter(normalize)
    .map((word) => {
      const english = translateWord(word)
      return [wordStart(normalize(word)), ...(english ? [wholeWord(english)] : [])]
    })
  const localized = new Map(
    lang === FALLBACK ? [] : CATEGORIES.map((c) => [c.slug, normalize(categoryName(lang, c.slug))]),
  )
  const results = []
  for (const { image, fields: authored } of INDEX) {
    const fields = localized.size ? [...authored, [localized.get(image.category), 4]] : authored
    let score = 0
    const matchesAll = matchers.every((forms) => {
      const hit = fields.reduce((sum, [text, weight]) => sum + (forms.some((re) => re.test(text)) ? weight : 0), 0)
      score += hit
      return hit > 0
    })
    if (matchesAll) results.push({ image, score })
  }
  return results.sort((a, b) => b.score - a.score || b.image.likes - a.image.likes).map((r) => r.image)
}

const ALL_TAGS = [...new Set(IMAGES.flatMap((i) => i.tags))]

export function suggest(query, lang = FALLBACK, limit = 8) {
  const q = normalize(query)
  if (!q) return []
  const re = wordStart(q)
  const out = []
  CATEGORIES.forEach((c) => {
    const label = categoryName(lang, c.slug)
    if (re.test(normalize(c.name)) || re.test(normalize(label))) out.push({ type: 'category', label, slug: c.slug })
  })
  const tagHits = ALL_TAGS.filter((t) => re.test(normalize(t)))
  const trendingFirst = [...tagHits].sort(
    (a, b) => Number(TRENDING_TERMS.includes(b)) - Number(TRENDING_TERMS.includes(a)) || a.length - b.length,
  )
  trendingFirst.slice(0, 4).forEach((t) => out.push({ type: 'tag', label: t }))
  AUTHORS.filter((a) => re.test(normalize(`${a.name} ${a.handle}`))).forEach((a) =>
    out.push({ type: 'author', label: a.name, authorId: a.id }),
  )
  IMAGES.filter((i) => re.test(normalize(i.title)))
    .slice(0, 4)
    .forEach((i) => out.push({ type: 'image', label: i.title, imageId: i.id }))
  // Several words ("sun beach") rarely start one title, so fill up with real search results.
  if (out.length < limit) {
    const shown = new Set(out.map((s) => s.imageId))
    searchImages(query, lang)
      .filter((i) => !shown.has(i.id))
      .slice(0, Math.min(4, limit - out.length))
      .forEach((i) => out.push({ type: 'image', label: i.title, imageId: i.id }))
  }
  return out.slice(0, limit)
}

export const searchPath = (q) => `/search?q=${encodeURIComponent(q.trim())}`
