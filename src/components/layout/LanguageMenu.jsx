import { GB, RU, UZ } from 'country-flag-icons/react/3x2'
import { usePopover } from '../../hooks/usePopover.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { LANGUAGES } from '../../i18n/core.js'
import { cx } from '../../lib/format.js'

const FLAGS = { uz: UZ, ru: RU, en: GB }

function Flag({ code }) {
  const Svg = FLAGS[code]
  return <Svg aria-hidden="true" className="block h-5 w-[30px] rounded-[4px] shadow-[0_0_0_1px_rgba(0,0,0,0.12)]" />
}

/** The header's language picker: the current flag opens a row with a flag for each language. */
export default function LanguageMenu() {
  const { lang, setLanguage, t } = useI18n()
  const { open, toggle, close, containerRef, triggerRef } = usePopover()
  const current = LANGUAGES.find((l) => l.code === lang)
  const label = `${t('language.label')}: ${current.name}`

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={toggle}
      >
        <Flag code={lang} />
      </button>

      {open && (
        <div
          role="group"
          aria-label={t('language.label')}
          // Nudged to the right so the row stays on screen next to the other header buttons.
          className="absolute -right-20 top-full z-50 mt-2 flex animate-pop gap-1 rounded-full border border-line bg-surface p-1.5 shadow-lift sm:-right-12"
        >
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              lang={l.code}
              aria-pressed={lang === l.code}
              aria-label={l.name}
              title={l.name}
              className={cx(
                'flex h-11 w-12 items-center justify-center rounded-full transition hover:bg-cream',
                lang === l.code && 'bg-beige ring-2 ring-accent',
              )}
              onClick={() => {
                setLanguage(l.code)
                close(true)
              }}
            >
              <Flag code={l.code} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
