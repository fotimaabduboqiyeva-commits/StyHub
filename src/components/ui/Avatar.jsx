import { useState } from 'react'
import { User } from 'lucide-react'
import { cx, initials } from '../../lib/format.js'

const SIZES = {
  '2xs': 'h-5 w-5 text-[9px]',
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-28 w-28 text-3xl sm:h-32 sm:w-32 sm:text-4xl',
}

const DEFAULT_COLORS = ['#80583e', '#3f2c22']

/**
 * The photo when `src` is given, otherwise initials on a warm gradient.
 * Without a name (no profile) it shows a generic user icon.
 */
export default function Avatar({ name, src, colors = DEFAULT_COLORS, size = 'sm', className }) {
  const [broken, setBroken] = useState(null)
  const base = cx(
    'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-bold tracking-wide',
    SIZES[size],
    className,
  )

  if (src && src !== broken) {
    return (
      <span aria-hidden="true" className={cx(base, 'bg-beige')}>
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setBroken(src)} />
      </span>
    )
  }

  if (!name) {
    return (
      <span aria-hidden="true" className={cx(base, 'bg-beige text-accent')}>
        <User className="h-1/2 w-1/2" />
      </span>
    )
  }

  return (
    <span
      aria-hidden="true"
      className={cx(base, 'text-white')}
      style={{ background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]})` }}
    >
      {initials(name)}
    </span>
  )
}
