import { BASE_IMAGES } from './images.js'
import { authorById } from './authors.js'
import { categoryBySlug, CATEGORIES } from './categories.js'
import { webImageById } from './webImages.js'

const DAY = 86_400_000
const NOW = Date.now()

export const IMAGES = BASE_IMAGES.map((image) => ({
  ...image,
  author: authorById(image.authorId),
  categoryName: categoryBySlug(image.category).name,
  createdAt: NOW - image.daysAgo * DAY,
}))

const IMAGE_MAP = new Map(IMAGES.map((i) => [i.id, i]))

/** Library pictures, plus the internet pictures seen or saved so far. */
export const imageById = (id) => IMAGE_MAP.get(id) || webImageById(id)
export const imagesByIds = (ids) => ids.map(imageById).filter(Boolean)

export const imagesInCategory = (slug) => IMAGES.filter((i) => i.category === slug)

export const byPopular = (a, b) => b.likes - a.likes || a.daysAgo - b.daysAgo
export const byNewest = (a, b) => a.daysAgo - b.daysAgo || b.likes - a.likes

export function sortImages(list, sort) {
  if (sort === 'newest') return [...list].sort(byNewest)
  if (sort === 'popular') return [...list].sort(byPopular)
  return list
}

// One image from each category in turn, so the default gallery feels varied.
export const MIXED_IMAGES = (() => {
  const groups = CATEGORIES.map((c) => imagesInCategory(c.slug).sort(byPopular))
  const longest = Math.max(...groups.map((g) => g.length))
  const out = []
  for (let i = 0; i < longest; i += 1) {
    // Rotate the starting category each round to avoid visible column patterns.
    for (let j = 0; j < groups.length; j += 1) {
      const item = groups[(j + i * 3) % groups.length][i]
      if (item) out.push(item)
    }
  }
  return out
})()

export const TRENDING_IMAGES = [...IMAGES]
  .sort((a, b) => b.likes / Math.sqrt(b.daysAgo + 5) - a.likes / Math.sqrt(a.daysAgo + 5))
  .slice(0, 12)

export const RECENT_IMAGES = [...IMAGES].sort(byNewest).slice(0, 14)

export const TRENDING_TERMS = ['bedroom', 'summer', 'flowers', 'minimal', 'dessert', 'italy', 'sunglasses', 'desk setup']

export function topTags(list, limit = 10) {
  const counts = new Map()
  list.forEach((image) => image.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)))
  return [...counts.entries()]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag]) => tag)
}

export function similarImages(image, limit = 12) {
  const tags = new Set(image.tags)
  return IMAGES.filter((other) => other.id !== image.id)
    .map((other) => {
      const shared = other.tags.filter((t) => tags.has(t)).length
      const score =
        shared * 3 + (other.category === image.category ? 4 : 0) + (other.authorId === image.authorId ? 0.5 : 0)
      return { other, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.other.likes - a.other.likes)
    .slice(0, limit)
    .map((x) => x.other)
}

export function recommendImages(likedIds, savedIds, limit = 15) {
  const weights = new Map()
  const tagWeights = new Map()
  const learn = (id, weight) => {
    const image = imageById(id)
    // Internet pictures have no category or tags to learn from.
    if (!image || image.web) return
    weights.set(image.category, (weights.get(image.category) || 0) + weight)
    image.tags.forEach((t) => tagWeights.set(t, (tagWeights.get(t) || 0) + weight))
  }
  likedIds.forEach((id) => learn(id, 2))
  savedIds.forEach((id) => learn(id, 1))

  if (weights.size === 0) {
    return { images: MIXED_IMAGES.slice(0, limit), interests: [] }
  }

  const ranked = [...weights.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
  const known = new Set([...likedIds, ...savedIds])
  const queues = ranked.map(([slug]) =>
    imagesInCategory(slug)
      .filter((i) => !known.has(i.id))
      .map((i) => ({
        i,
        score: i.tags.reduce((s, t) => s + (tagWeights.get(t) || 0), 0) * 200 + i.likes,
      }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.i),
  )
  const images = []
  // The strongest interest gets two picks per round.
  while (images.length < limit && queues.some((q) => q.length)) {
    queues.forEach((q, index) => {
      images.push(...q.splice(0, index === 0 ? 2 : 1))
    })
  }
  return {
    images: images.slice(0, limit),
    // Category slugs, so the page can name them in the active language.
    interests: ranked.map(([slug]) => slug),
  }
}
