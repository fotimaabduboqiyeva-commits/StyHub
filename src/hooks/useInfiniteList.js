import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

// Remembers how far each history entry was expanded, so "back" restores the scroll position.
const cache = new Map()

export function useInfiniteList(items, { pageSize = 20, resetKey = '' } = {}) {
  const location = useLocation()
  const key = `${location.key}|${location.pathname}|${resetKey}`
  const [state, setState] = useState(() => ({ key, count: cache.get(key) ?? pageSize }))
  const count = state.key === key ? state.count : (cache.get(key) ?? pageSize)
  const sentinelRef = useRef(null)
  const hasMore = count < items.length

  const loadMore = useCallback(() => {
    const next = count + pageSize
    cache.set(key, next)
    setState({ key, count: next })
  }, [count, key, pageSize])

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasMore || !('IntersectionObserver' in window)) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect()
          loadMore()
        }
      },
      { rootMargin: '0px 0px 500px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loadMore])

  return { visible: items.slice(0, count), hasMore, loadMore, sentinelRef }
}
