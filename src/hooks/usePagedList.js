import { useCallback, useEffect, useRef, useState } from 'react'
import { api, isAbort } from '../lib/api.js'

/** The value, but only after it stopped changing for `delay` ms. */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

const PAGE = 20

/**
 * A list loaded page by page from an endpoint that answers `{ [itemsKey]: [...], total }`.
 * `path(offset, limit)` builds the URL (return null to stay idle). The list restarts whenever
 * `path(0)` changes; an older request is cancelled when a newer one starts.
 */
export function usePagedList(path, { itemsKey = 'users', limit = PAGE } = {}) {
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const controller = useRef(null)
  const pathRef = useRef(path)
  pathRef.current = path
  const first = path(0, limit)

  const fetchPage = useCallback(
    async (offset) => {
      const url = pathRef.current(offset, limit)
      if (!url) return
      controller.current?.abort()
      const mine = new AbortController()
      controller.current = mine
      setError(null)
      if (offset === 0) setLoading(true)
      else setLoadingMore(true)
      try {
        const data = await api(url, { signal: mine.signal })
        const page = data[itemsKey] || []
        setTotal(Number(data.total) || 0)
        setItems((previous) => {
          if (offset === 0) return page
          const known = new Set(previous.map((item) => item.id))
          return [...previous, ...page.filter((item) => !known.has(item.id))]
        })
        setLoading(false)
        setLoadingMore(false)
      } catch (failure) {
        if (isAbort(failure)) return
        setError(failure)
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [itemsKey, limit],
  )

  useEffect(() => {
    if (!first) {
      setItems([])
      setTotal(0)
      setLoading(false)
      return undefined
    }
    setItems([])
    fetchPage(0)
    return () => controller.current?.abort()
  }, [first, fetchPage])

  const reload = useCallback(() => fetchPage(0), [fetchPage])
  const loadMore = useCallback(() => fetchPage(items.length), [fetchPage, items.length])
  const patchItem = useCallback(
    (id, patch) => setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item))),
    [],
  )
  const removeItem = useCallback((id) => {
    setItems((list) => list.filter((item) => item.id !== id))
    setTotal((n) => Math.max(0, n - 1))
  }, [])

  return {
    items,
    total,
    loading,
    loadingMore,
    error,
    hasMore: items.length < total,
    reload,
    loadMore,
    patchItem,
    removeItem,
  }
}
