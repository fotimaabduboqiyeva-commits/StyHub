// Verifies that every image URL the app can request answers with HTTP 200.
// Usage: npm run check:images
import { BASE_IMAGES } from '../src/data/images.js'
import { CATEGORIES } from '../src/data/categories.js'
import { SEED_BOARDS, NOTIFICATIONS } from '../src/data/seed.js'
import {
  AVAILABLE_THUMB_WIDTH,
  CARD_WIDTHS,
  cropUrl,
  LARGE_WIDTHS,
  largeUrl,
  originalUrl,
  thumbUrl,
} from '../src/lib/images.js'

const CONCURRENCY = 12
// Card crops used outside the masonry: rails, hero, category tiles, board covers, picker.
const EXTRA_CARD_RATIOS = [1.1, 1.3]
const HERO = { 1615874959474: 1.45, 1581044777550: 1.65, 1533105079780: 1.4 }

const problems = []
const ids = new Set()

for (const image of BASE_IMAGES) {
  if (ids.has(image.id)) problems.push(`Duplicate image id ${image.id}`)
  ids.add(image.id)
  if (!image.title || !image.description || image.tags.length === 0) problems.push(`Incomplete data for ${image.id}`)
}
for (const category of CATEGORIES) {
  const count = BASE_IMAGES.filter((i) => i.category === category.slug).length
  console.log(`  ${category.name.padEnd(16)} ${count} images`)
  if (count < 6) problems.push(`${category.name} has only ${count} images`)
}
const referenced = [
  ...SEED_BOARDS.flatMap((b) => b.imageIds),
  ...NOTIFICATIONS.filter((n) => n.to.type === 'image').map((n) => n.to.id),
  ...Object.keys(HERO),
]
referenced.filter((id) => !ids.has(id)).forEach((id) => problems.push(`Unknown image id referenced: ${id}`))

const urls = new Set()
for (const { photo, ratio, id } of BASE_IMAGES) {
  const ratios = [ratio, ...EXTRA_CARD_RATIOS, ...(HERO[id] ? [HERO[id]] : [])]
  ratios.forEach((r) => CARD_WIDTHS.forEach((w) => urls.add(cropUrl(photo, w, r))))
  LARGE_WIDTHS.forEach((w) => urls.add(largeUrl(photo, w)))
  urls.add(largeUrl(photo))
  urls.add(originalUrl(photo))
  urls.add(thumbUrl(photo))
  urls.add(cropUrl(photo, 320, 1)) // add-ideas picker
  urls.add(cropUrl(photo, 480, 0.75)) // category tile
  urls.add(cropUrl(photo, 480, 1.125)) // board cover, large
  urls.add(cropUrl(photo, 240, 1.125)) // board cover, small
}

async function check(url) {
  let last = 'no response'
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(30_000) })
      if (response.status === 200 && response.headers.get('content-type')?.startsWith('image/')) return null
      last = `HTTP ${response.status}`
    } catch (error) {
      last = error.message
    }
    // The CDN can fail a freshly generated size once; a missing photo fails every attempt.
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)))
  }
  return `${last}  ${url}`
}

/** Checks a list of URLs and returns the ones that failed, with the reason. */
async function checkAll(list, concurrency) {
  const queue = [...list]
  const failed = []
  let done = 0
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (queue.length) {
        const url = queue.pop()
        const reason = await check(url)
        if (reason) failed.push({ url, reason })
        done += 1
        if (done % 500 === 0) console.log(`  ${done}/${list.length}`)
      }
    }),
  )
  return failed
}

const total = urls.size
console.log(`\nChecking ${total} URLs for ${BASE_IMAGES.length} images (thumbnail width ${AVAILABLE_THUMB_WIDTH})...`)

let failed = await checkAll([...urls], CONCURRENCY)
if (failed.length) {
  // A second, gentler pass so a brief network hiccup is not reported as a broken image.
  console.log(`  Re-checking ${failed.length} URL(s) one at a time...`)
  await new Promise((resolve) => setTimeout(resolve, 5000))
  failed = await checkAll(
    failed.map((f) => f.url),
    1,
  )
}
problems.push(...failed.map((f) => f.reason))

console.log(`\nImages: ${BASE_IMAGES.length}   URLs checked: ${total}   Failures: ${problems.length}`)
if (problems.length) {
  console.error(problems.join('\n'))
  process.exitCode = 1
}
