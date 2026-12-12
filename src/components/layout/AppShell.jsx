import Sidebar from './Sidebar.jsx'
import Header from './Header.jsx'
import BottomTabs from './BottomTabs.jsx'
import MobileDrawer from './MobileDrawer.jsx'
import DialogHost from './DialogHost.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'

export default function AppShell({ children, pageKey }) {
  const { t } = useI18n()
  return (
    <>
      <button
        type="button"
        className="btn-primary fixed left-3 top-3 z-[80] -translate-y-24 focus:translate-y-0"
        onClick={() => document.getElementById('main')?.focus()}
      >
        {t('common.skip')}
      </button>
      <Sidebar />
      <div className="flex min-h-screen min-w-0 flex-col md:pl-[76px] lg:pl-60">
        <Header />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 pb-28 outline-none md:pb-12">
          <div key={pageKey} className="animate-page">
            {children}
          </div>
        </main>
      </div>
      <BottomTabs />
      <MobileDrawer />
      <DialogHost />
    </>
  )
}
