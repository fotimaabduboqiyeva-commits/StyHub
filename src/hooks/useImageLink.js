import { useLocation } from 'react-router-dom'

/**
 * Link props that open the preview modal on top of the current page.
 * Moving between images inside the preview replaces the history entry,
 * so a single "back" always closes it.
 */
export function useImageLink() {
  const location = useLocation()
  const inPreview = location.pathname.startsWith('/image/')
  const background = inPreview ? location.state?.background : location

  return (imageId, list) => ({
    to: `/image/${imageId}`,
    replace: inPreview,
    state: { background, list },
  })
}
