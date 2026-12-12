import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Plus, X } from 'lucide-react'
import Logo from '../ui/Logo.jsx'
import SidebarContent from './SidebarContent.jsx'
import ThemeSwitch from './ThemeSwitch.jsx'
import { useBackdropClose } from '../ui/Modal.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { useUI } from '../../context/UIContext.jsx'
import { useDialog } from '../../hooks/useDialog.js'
import { useBoardActions } from '../../hooks/useBoardActions.js'

function DrawerPanel({ onClose }) {
  const ref = useDialog({ onClose })
  const backdrop = useBackdropClose(onClose)
  const { createBoard } = useBoardActions()
  const { t } = useI18n()

  // The drawer only exists below the desktop breakpoint.
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)')
    const onChange = (e) => e.matches && onClose()
    query.addEventListener?.('change', onChange)
    return () => query.removeEventListener?.('change', onChange)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-[60] animate-fade bg-black/45 backdrop-blur-sm lg:hidden" {...backdrop}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={t('nav.menu')}
        tabIndex={-1}
        className="flex h-full w-[min(19rem,86vw)] animate-slide flex-col bg-surface shadow-lift outline-none"
      >
        <div className="flex shrink-0 items-center justify-between px-5 pb-3 pt-4">
          <Logo />
          <button type="button" className="icon-btn -mr-2" data-autofocus aria-label={t('nav.closeMenu')} onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="slim-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
          <button type="button" className="btn-primary mb-3 w-full" onClick={createBoard}>
            <Plus size={17} aria-hidden="true" />
            {t('board.createButton')}
          </button>
          <SidebarContent onNavigate={onClose} />
        </div>
        <div className="pb-safe shrink-0 border-t border-line">
          <div className="p-3">
            <ThemeSwitch />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default function MobileDrawer() {
  const { drawerOpen, closeDrawer } = useUI()
  return drawerOpen ? <DrawerPanel onClose={closeDrawer} /> : null
}
