// Turns a picture chosen on the device into a small square data URL that fits in localStorage.
export const PHOTO_SIZE = 320
const MAX_FILE_BYTES = 10 * 1024 * 1024

function decode(url) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
}

/** An error to show to the user: `i18nKey` names its text in src/i18n. */
class PhotoError extends Error {
  constructor(i18nKey) {
    super(i18nKey)
    this.i18nKey = i18nKey
  }
}

/** Center-crops and downscales. Throws a PhotoError when the file cannot be used. */
export async function preparePhoto(file) {
  if (!file.type.startsWith('image/')) throw new PhotoError('photo.notImage')
  if (file.size > MAX_FILE_BYTES) throw new PhotoError('photo.tooLarge')

  const unreadable = 'photo.unreadable'
  const url = URL.createObjectURL(file)
  try {
    const image = await decode(url).catch(() => {
      throw new PhotoError(unreadable)
    })
    const side = Math.min(image.naturalWidth, image.naturalHeight)
    if (!side) throw new PhotoError(unreadable)

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = Math.min(side, PHOTO_SIZE)
    const context = canvas.getContext('2d')
    if (!context) throw new PhotoError(unreadable)
    // JPEG has no transparency: without a backdrop, clear pixels would turn black.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    const result = canvas.toDataURL('image/jpeg', 0.85)
    if (!result.startsWith('data:image/jpeg')) throw new PhotoError(unreadable)
    return result
  } finally {
    URL.revokeObjectURL(url)
  }
}
