import { AUTHORS } from './authors.js'

const LINES = [
  'The light in this one is so gentle.',
  'Saving this for later, thank you for sharing.',
  'The colour palette is exactly what I was looking for.',
  'This made my whole mood board make sense.',
  'Simple, and somehow it says everything.',
  'I keep coming back to this.',
  'Love the composition here.',
  'Adding this straight to my inspiration list.',
]

const hash = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

// Deterministic demo comments so every image keeps the same thread between visits.
export function seedCommentsFor(image) {
  // No made-up comments under other people’s pictures from the internet.
  if (image.web) return []
  const h = hash(image.id)
  const count = h % 3
  const others = AUTHORS.filter((a) => a.id !== image.authorId)
  return Array.from({ length: count }, (_, i) => ({
    id: `seed-${image.id}-${i}`,
    authorId: others[(h + i * 4) % others.length].id,
    text: LINES[((h >>> 3) + i * 3) % LINES.length],
    hoursAgo: 3 + ((h >>> (i + 2)) % 60) + i * 20,
  }))
}
