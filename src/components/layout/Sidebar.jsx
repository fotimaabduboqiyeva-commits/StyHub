import { PanelLeftOpen } from 'lucide-react'
import Logo from '../ui/Logo.jsx'
import SidebarContent from './SidebarContent.jsx'
import ThemeSwitch from './ThemeSwitch.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { useUI } from '../../context/UIContext.jsx'

export default function Sidebar() {
  const { openDrawer } = useUI()
  const { t } = useI18n()

  return (
    <>
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-surface lg:flex">
        <div className="shrink-0 px-6 pb-5 pt-6">
          <Logo />
        </div>
        <div className="slim-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
          <SidebarContent />
        </div>
        <div className="shrink-0 border-t border-line p-3 [@media(max-height:900px)]:py-2">
          <ThemeSwitch />
        </div>
      </aside>

      {/* Tablet icon rail */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[76px] flex-col items-center border-r border-line bg-surface md:flex lg:hidden">
        <div className="flex shrink-0 flex-col items-center gap-2 pb-3 pt-4">
          <Logo compact />
          <button type="button" className="icon-btn" aria-label={t('nav.expand')} title={t('nav.expand')} onClick={openDrawer}>
            <PanelLeftOpen size={19} aria-hidden="true" />
          </button>
        </div>
        <div className="no-scrollbar min-h-0 w-full flex-1 overflow-y-auto overscroll-contain pb-3">
          <SidebarContent compact />
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1 border-t border-line py-3 [@media(max-height:900px)]:py-2">
          <ThemeSwitch compact />
        </div>
      </aside>
    </>
  )
}
