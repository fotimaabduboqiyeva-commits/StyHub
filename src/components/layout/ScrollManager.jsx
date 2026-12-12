import { useEffect, useLayoutEffect, useRef } from 'react'
import { useNavigationType } from 'react-router-dom'

const positions = new Map()

/**
 * New pages start at the top; going back restores where you were.
 * Opening or closing the preview modal leaves the page key unchanged, so nothing moves.
 */
export default function ScrollManager({ pageLocation }) {
  const navigationType = useNavigationType()
  const q = new URLSearchParams(pageLocation.search).get('q') || ''
  const pageKey = `${pageLocation.pathname}?${q}`
  // Typed or hand-edited URLs share one history key, so the page is part of the id.
  const entryId = `${pageLocation.key}|${pageKey}`
  const entry = useRef(entryId)
  const previousPage = useRef(null)

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    const remember = () => positions.set(entry.current, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [])

  useLayoutEffect(() => {
    entry.current = entryId
    if (previousPage.current === pageKey) return
    const first = previousPage.current === null
    previousPage.current = pageKey
    if (first) return
    const saved = navigationType === 'POP' ? positions.get(entryId) : undefined
    if (saved === undefined) {
      window.scrollTo(0, 0)
      return
    }
    // Wait a frame so the masonry has measured itself and the page has its full height.
    window.scrollTo(0, saved)
    window.requestAnimationFrame(() => window.scrollTo(0, saved))
  }, [pageKey, entryId, navigationType])

  return null
}
