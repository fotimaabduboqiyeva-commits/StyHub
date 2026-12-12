import { useEffect, useRef } from 'react'

/**
 * setInterval that sleeps while the tab is hidden and, by default, runs once right away when the
 * tab becomes visible again. `delay` null (or 0) turns it off.
 */
export function useVisibleInterval(callback, delay, { refreshOnVisible = true } = {}) {
  const saved = useRef(callback)
  useEffect(() => {
    saved.current = callback
  })

  useEffect(() => {
    if (!delay) return undefined
    let timer = 0
    const stop = () => window.clearInterval(timer)
    const start = () => {
      stop()
      if (!document.hidden) timer = window.setInterval(() => saved.current(), delay)
    }
    const onVisibility = () => {
      if (document.hidden) {
        stop()
        return
      }
      if (refreshOnVisible) saved.current()
      start()
    }
    start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [delay, refreshOnVisible])
}
