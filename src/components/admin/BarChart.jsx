import { useId, useState } from 'react'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { formatDate } from '../../lib/datetime.js'

const W = 600
const H = 180
const PAD = { top: 12, right: 8, bottom: 24, left: 34 }

/** Nice round maximum for the axis: 1, 2, 5, 10, 20, 50 ... */
function niceMax(value) {
  if (value <= 5) return 5
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 5, 10].find((m) => m * power >= value)
  return step * power
}

/**
 * Bars per day as an accessible inline SVG: title and desc for screen readers, tooltips on hover
 * and keyboard focus, and a visually hidden table with the same numbers.
 * `data` is [{ date, count }]; `title` and `desc` are already translated.
 */
export default function BarChart({ data, title, desc, total, tone = 'primary' }) {
  const { lang, t, num } = useI18n()
  const id = useId()
  const [active, setActive] = useState(null)
  const gradient = `${id}-g`
  const colour = tone === 'soft' ? 'color-mix(in srgb, rgb(var(--c-primary)) 55%, rgb(var(--c-sand)))' : 'rgb(var(--c-primary))'
  const max = niceMax(Math.max(0, ...data.map((d) => d.count)))
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const slot = innerW / Math.max(data.length, 1)
  const barW = Math.max(2, slot * 0.68)
  const x = (i) => PAD.left + i * slot + (slot - barW) / 2
  const y = (count) => PAD.top + innerH - (count / max) * innerH
  const ticks = [0, max / 2, max]
  const activeItem = active === null ? null : data[active]
  const tipLeft = active === null ? 0 : Math.min(Math.max(((x(active) + barW / 2) / W) * 100, 12), 88)

  return (
    <figure className="min-w-0 rounded-3xl border border-line bg-surface p-4 shadow-soft transition duration-200 hover:shadow-lift sm:p-5">
      <figcaption className="mb-3 flex items-baseline justify-between gap-3">
        <span className="text-2xl">{title}</span>
        {total !== undefined && <span className="font-serif text-3xl font-semibold leading-none">{total}</span>}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby={`${id}-t ${id}-d`}
          className="block h-auto w-full text-muted"
        >
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={colour} />
              <stop offset="1" stopColor={colour} stopOpacity="0.45" />
            </linearGradient>
          </defs>
          <title id={`${id}-t`}>{title}</title>
          <desc id={`${id}-d`}>{desc}</desc>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-line" strokeWidth="1" strokeDasharray="3 4" />
              <text x={PAD.left - 6} y={y(tick) + 3} textAnchor="end" fontSize="10" className="fill-current">
                {num(tick)}
              </text>
            </g>
          ))}
          {data.map((d, i) => (
            <g key={d.date}>
              {/* A wider invisible target keeps tiny bars easy to hit. */}
              <rect
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive((a) => (a === i ? null : a))}
              />
              <rect
                x={x(i)}
                y={d.count ? y(d.count) : innerH + PAD.top - 1}
                width={barW}
                height={d.count ? innerH + PAD.top - y(d.count) : 1}
                rx="3"
                tabIndex={0}
                role="img"
                aria-label={t('admin.chart.point', { date: formatDate(lang, d.date), count: d.count })}
                fill={`url(#${gradient})`}
                className={`${active === i ? 'opacity-100' : 'opacity-85'} outline-none transition-opacity focus-visible:stroke-ink`}
                strokeWidth="2"
                onFocus={() => setActive(i)}
                onBlur={() => setActive((a) => (a === i ? null : a))}
              />
            </g>
          ))}
          {[0, Math.floor((data.length - 1) / 2), data.length - 1]
            .filter((i, n, all) => data[i] && all.indexOf(i) === n)
            .map((i) => (
              <text
                key={i}
                x={x(i) + barW / 2}
                y={H - 6}
                textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
                fontSize="10"
                className="fill-current"
              >
                {formatDate(lang, data[i].date).slice(0, 5)}
              </text>
            ))}
        </svg>
        {activeItem && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-xl bg-ink px-2.5 py-1.5 text-xs font-semibold text-page shadow-lift"
            style={{ left: `${tipLeft}%` }}
          >
            {formatDate(lang, activeItem.date)}: {num(activeItem.count)}
          </div>
        )}
      </div>
      {/* A table ignores the 1px clip of sr-only, so the clip sits on a wrapper div. */}
      <div className="sr-only">
      <table>
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{t('admin.chart.date')}</th>
            <th scope="col">{t('admin.chart.count')}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{formatDate(lang, d.date)}</th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  )
}
