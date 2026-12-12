import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import PalettePicker from './PalettePicker.jsx'
import { cx } from '../../lib/format.js'

export default function ThemeSwitch({ compact = false }) {
  const { dark, toggle } = useTheme()
  const { t } = useI18n()
  const Icon = dark ? Moon : Sun

  if (compact) {
    return (
      <>
        <PalettePicker compact />
        <button
          type="button"
          role="switch"
          aria-checked={dark}
          aria-label={t('theme.aria')}
          title={t('theme.aria')}
          className="icon-btn !h-11 !w-11"
          onClick={toggle}
        >
          <Icon size={20} aria-hidden="true" />
        </button>
      </>
    )
  }

  return (
    <>
      <PalettePicker />
      <button type="button" role="switch" aria-checked={dark} className="menu-item !py-3 [@media(max-height:900px)]:!py-2" onClick={toggle}>
      <Icon size={19} aria-hidden="true" />
      <span className="flex-1">{t('theme.label')}</span>
      <span
        aria-hidden="true"
        className={cx('relative h-6 w-11 rounded-full transition-colors', dark ? 'bg-accent' : 'bg-sand/70')}
      >
        <span
          className={cx(
            'absolute left-1 top-1 h-4 w-4 rounded-full shadow transition-transform',
            dark ? 'translate-x-5 bg-page' : 'bg-surface',
          )}
        />
      </span>
      </button>
    </>
  )
}
