import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import SectionHeading from '../ui/SectionHeading.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** Horizontally scrolling row with arrow controls. */
export default function Rail({ title, subtitle, action, children }) {
  const { t } = useI18n()
  const ref = useRef(null)
  const [edges, setEdges] = useState({ start: true, end: false })

  const measure = useCallback(() => {
    const node = ref.current
    if (!node) return
    setEdges({
      start: node.scrollLeft <= 4,
      end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 4,
    })
  }, [])

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  const scroll = (direction) => {
    const node = ref.current
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    node?.scrollBy({ left: direction * node.clientWidth * 0.8, behavior: reduced ? 'auto' : 'smooth' })
  }

  return (
    <section>
      <SectionHeading title={title} subtitle={subtitle}>
        {action}
        <div className="hidden gap-2 sm:flex">
          <button
            type="button"
            className="icon-btn border border-line bg-surface disabled:opacity-35"
            aria-label={t('gallery.scrollBack', { title })}
            disabled={edges.start}
            onClick={() => scroll(-1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn border border-line bg-surface disabled:opacity-35"
            aria-label={t('gallery.scrollForward', { title })}
            disabled={edges.end}
            onClick={() => scroll(1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </SectionHeading>
      <ul
        ref={ref}
        onScroll={measure}
        className="no-scrollbar relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-6 pt-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-8 lg:scroll-px-8 lg:px-8"
      >
        {children}
      </ul>
    </section>
  )
}
