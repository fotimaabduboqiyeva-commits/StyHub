// Unsplash URL builders. Shared by the app and scripts/check-images.mjs.
const HOST = 'https://images.unsplash.com/photo-'

export const CARD_WIDTHS = [240, 360, 480, 640, 800]
export const LARGE_WIDTHS = [640, 960, 1280, 1600]
export const AVAILABLE_THUMB_WIDTH = 160

// Internet pictures come as a complete address and exist in one size only.
const isFullUrl = (photo) => photo.startsWith('https://')

export function cropUrl(photo, width, ratio, quality = 75) {
  if (isFullUrl(photo)) return photo
  const height = Math.round(width * ratio)
  return `${HOST}${photo}?w=${width}&h=${height}&fit=crop&auto=format&q=${quality}`
}

export const cardSrcSet = (photo, ratio) =>
  isFullUrl(photo) ? undefined : CARD_WIDTHS.map((w) => `${cropUrl(photo, w, ratio)} ${w}w`).join(', ')

// Uncropped: fit=crop without a height simply scales to the requested width.
export const largeUrl = (photo, width = 1280) =>
  isFullUrl(photo) ? photo : `${HOST}${photo}?w=${width}&fit=crop&auto=format&q=80`

export const largeSrcSet = (photo) =>
  isFullUrl(photo) ? undefined : LARGE_WIDTHS.map((w) => `${largeUrl(photo, w)} ${w}w`).join(', ')

export const originalUrl = (photo) => (isFullUrl(photo) ? photo : `${HOST}${photo}?fm=jpg&q=90`)

export const thumbUrl = (photo) => cropUrl(photo, AVAILABLE_THUMB_WIDTH, 1, 70)
