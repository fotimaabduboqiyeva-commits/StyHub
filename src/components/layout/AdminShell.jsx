import { LogOut } from 'lucide-react'
import Logo from '../ui/Logo.jsx'
import LanguageMenu from './LanguageMenu.jsx'
import DialogHost from './DialogHost.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** The admin area: its own slim header. No profile, no site menus: just the language and Log out. */
export default function AdminShell({ children }) {
  const { t } = useI18n()
  const { user, logout } = useAuth()
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/70 bg-page/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1600px] items-center gap-2 px-3 py-3 sm:gap-4 sm:px-6 lg:px-8">
          <Logo />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <LanguageMenu />
            {user && (
              <button type="button" className="btn-ghost !h-10 !min-h-0 gap-2 !px-3" onClick={logout}>
                <LogOut size={18} aria-hidden="true" />
                <span>{t('auth.logout')}</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto min-w-0 max-w-[1600px] pb-12 outline-none">
        {children}
      </main>
      <DialogHost />
    </>
  )
}
