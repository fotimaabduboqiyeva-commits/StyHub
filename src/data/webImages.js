// Pictures found on the internet. Unlike the library they are not part of the app, so the
// few details needed to show one again are saved together with the user's likes and boards.
const ID = /^ov-[0-9a-f-]{36}$/i
const THUMBNAIL_HOST = 'https://api.openverse.org/'
const registry = new Map()

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '')
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export const isWebId = (id) => typeof id === 'string' && ID.test(id)

/**
 * Validates the saved details of one picture and returns it in the same shape as a library
 * image, or null when the details cannot be trusted.
 */
export function registerWebImage(snapshot) {
  if (!snapshot || !isWebId(snapshot.id)) return null
  const { id, thumbnail, page } = snapshot
  if (!String(thumbnail).startsWith(THUMBNAIL_HOST) || !String(page).startsWith('https://')) return null

  const naturalRatio = Number.isFinite(snapshot.ratio) && snapshot.ratio > 0 ? clamp(snapshot.ratio, 0.4, 2.5) : 1
  const saved = {
    id,
    title: text(snapshot.title, 200),
    creator: text(snapshot.creator, 100),
    license: text(snapshot.license, 30),
    thumbnail,
    page,
    ratio: naturalRatio,
  }
  const known = registry.get(id)
  if (known && JSON.stringify(known.snapshot) === JSON.stringify(saved)) return known

  const image = {
    id,
    web: true,
    snapshot: saved,
    title: saved.title || 'Openverse',
    description: '',
    tags: [],
    category: null,
    categoryName: '',
    authorId: null,
    author: { name: saved.creator || 'Openverse', handle: '' },
    likes: 0,
    license: saved.license,
    page,
    photo: thumbnail,
    naturalRatio,
    // Very tall or very wide pictures are cropped so the grid stays even.
    ratio: clamp(naturalRatio, 0.65, 1.6),
  }
  registry.set(id, image)
  return image
}

export const webImageById = (id) => registry.get(id) || null
