import { Check, Palette } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext.jsx'
import { usePopover } from '../../hooks/usePopover.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { PALETTES } from '../../lib/palettes.js'
import { cx } from '../../lib/format.js'

function Swatch({ palette, active, onPick, label }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={label}
      title={label}
      className={cx(
        'flex h-7 w-7 items-center justify-center rounded-full border-2 transition hover:scale-110',
        active ? 'border-ink' : 'border-transparent',
      )}
      onClick={() => onPick(palette.id)}
    >
      <span className="flex h-5 w-5 items-center justify-center rounded-full text-white" style={{ background: palette.swatch }}>
        {active && <Check size={11} strokeWidth={3} aria-hidden="true" />}
      </span>
    </button>
  )
}

/** Colour theme choice: a row of round swatches, or (compact) a button that opens them. */
export default function PalettePicker({ compact = false }) {
  const { palette, setPalette } = useTheme()
  const { t } = useI18n()
  const { open, toggle, close, containerRef, triggerRef } = usePopover()
  const label = t('theme.palette.label')

  const swatches = (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-0.5">
      {PALETTES.map((p) => (
        <Swatch
          key={p.id}
          palette={p}
          active={palette === p.id}
          label={t(`theme.palette.${p.id}`)}
          onPick={(id) => {
            setPalette(id)
            close(true)
          }}
        />
      ))}
    </div>
  )

  const current = PALETTES.find((p) => p.id === palette) || PALETTES[0]
  const panel = (
    <div
      className={cx(
        'absolute z-50 w-[13.5rem] animate-pop rounded-3xl border border-line bg-surface p-3 shadow-lift',
        compact ? 'bottom-0 left-full ml-3' : 'bottom-full left-3 mb-2',
      )}
    >
      <p className="mb-2 px-1 text-xs font-bold uppercase tracking-[0.14em] text-muted">{label}</p>
      {swatches}
    </div>
  )

  if (!compact) {
    return (
      <div ref={containerRef} className="relative">
        <button
          ref={triggerRef}
          type="button"
          className="menu-item !py-3 [@media(max-height:900px)]:!py-2"
          aria-expanded={open}
          aria-haspopup="true"
          onClick={toggle}
        >
          <Palette size={19} aria-hidden="true" />
          <span className="flex-1">{label}</span>
          <span aria-hidden="true" className="h-5 w-5 rounded-full border border-line" style={{ background: current.swatch }} />
        </button>
        {open && panel}
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn !h-11 !w-11"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={toggle}
      >
        <Palette size={20} aria-hidden="true" />
      </button>
      {open && panel}
    </div>
  )
}
