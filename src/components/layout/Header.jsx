import { Link } from 'react-router-dom'
import { Menu, MessageCircle, Users } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useRealtime } from '../../context/RealtimeContext.jsx'
import Logo from '../ui/Logo.jsx'
import SearchBox from '../search/SearchBox.jsx'
import NotificationsMenu from './NotificationsMenu.jsx'
import ProfileMenu from './ProfileMenu.jsx'
import LanguageMenu from './LanguageMenu.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { useUI } from '../../context/UIContext.jsx'

export default function Header() {
  const { openDrawer } = useUI()
  const { t } = useI18n()
  const { user } = useAuth()
  const { unreadMessages } = useRealtime()

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-page/90 backdrop-blur-md">
      {/* On phones the search field wraps onto its own row. */}
      <div className="relative mx-auto flex w-full max-w-[1600px] flex-wrap items-center gap-x-1 gap-y-2 px-3 py-2.5 sm:gap-x-2 sm:px-6 md:flex-nowrap md:gap-x-4 md:py-3.5 lg:px-8">
        <button type="button" className="icon-btn md:hidden" aria-label={t('nav.openMenu')} onClick={openDrawer}>
          <Menu size={21} aria-hidden="true" />
        </button>
        <Logo className="md:hidden [&>span]:!text-[1.15rem] sm:[&>span]:!text-[1.35rem]" />
        <div className="order-last w-full md:order-none md:max-w-3xl md:flex-1">
          <SearchBox />
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {/* On phones People and Messages live in the avatar menu (and in Search). */}
          <Link to="/people" className="icon-btn hidden sm:inline-flex" aria-label={t('menu.people')} title={t('menu.people')}>
            <Users size={20} aria-hidden="true" />
          </Link>
          {user && (
            <Link
              to="/messages"
              className="icon-btn relative hidden sm:inline-flex"
              aria-label={unreadMessages ? t('chat.unreadLabel', { count: unreadMessages }) : t('menu.messages')}
              title={t('menu.messages')}
            >
              <MessageCircle size={20} aria-hidden="true" />
              {unreadMessages > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-page ring-2 ring-page"
                >
                  {unreadMessages > 99 ? '99+' : unreadMessages}
                </span>
              )}
            </Link>
          )}
          <LanguageMenu />
          <NotificationsMenu />
          <ProfileMenu />
        </div>
      </div>
    </header>
  )
}
