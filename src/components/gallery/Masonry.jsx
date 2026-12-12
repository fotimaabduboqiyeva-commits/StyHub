import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import PinCard from './PinCard.jsx'
import { columnsForWidth, distribute } from '../../lib/masonry.js'

export default function Masonry({ items, listIds, board }) {
  const ref = useRef(null)
  const [columnCount, setColumnCount] = useState(0)

  // Measured before paint, so the first frame already has the right layout.
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return undefined
    const measure = () => {
      if (node.clientWidth) setColumnCount(columnsForWidth(node.clientWidth))
    }
    measure()
    if (!('ResizeObserver' in window)) {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const columns = useMemo(
    () => (columnCount ? distribute(items, columnCount, (i) => i.ratio) : []),
    [items, columnCount],
  )
  const ids = useMemo(() => listIds ?? items.map((i) => i.id), [listIds, items])

  return (
    <div ref={ref} className="flex w-full items-start gap-3 sm:gap-4 lg:gap-5">
      {columns.map((column, index) => (
        // Columns are positional containers, so the index is a stable key.
        // eslint-disable-next-line react/no-array-index-key
        <div key={index} className="flex min-w-0 flex-1 flex-col gap-5">
          {column.map((image, row) => (
            <PinCard key={image.id} image={image} list={ids} board={board} eager={row === 0} />
          ))}
        </div>
      ))}
    </div>
  )
}
