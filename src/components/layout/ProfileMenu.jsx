import { Link } from 'react-router-dom'
import { Bookmark, LogIn, UserPlus, Heart, LayoutGrid, LogOut, MessageCircle, Moon, ShieldCheck, Sun, User, Users } from 'lucide-react'
import Avatar from '../ui/Avatar.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useRealtime } from '../../context/RealtimeContext.jsx'
import { useTheme } from '../../context/ThemeContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useUI } from '../../context/UIContext.jsx'
import { usePopover } from '../../hooks/usePopover.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'

/** Guests get Log in / Sign up buttons; a logged-in user gets the avatar menu. */
export default function ProfileMenu() {
  const { user, isAdmin, logout } = useAuth()
  const { unreadMessages } = useRealtime()
  const { dark, toggle: toggleTheme } = useTheme()
  const { toast } = useToast()
  const { openAuth } = useUI()
  const { open, toggle, close, containerRef, triggerRef } = usePopover()
  const { t } = useI18n()

  const authenticate = (mode) => () => {
    close()
    openAuth(mode)
  }

  const links = [
    { to: '/profile', labelKey: 'menu.viewProfile', icon: User },
    { to: '/profile?tab=saved', labelKey: 'menu.saved', icon: Bookmark },
    { to: '/profile?tab=liked', labelKey: 'menu.liked', icon: Heart },
    { to: '/collections', labelKey: 'menu.boards', icon: LayoutGrid },
    { to: '/messages', labelKey: 'menu.messages', icon: MessageCircle, badge: unreadMessages },
    { to: '/people', labelKey: 'menu.people', icon: Users },
    ...(isAdmin ? [{ to: '/admin', labelKey: 'menu.admin', icon: ShieldCheck }] : []),
  ]

  const doLogout = async () => {
    close()
    await logout()
    toast(msg('auth.loggedOut'), { key: 'auth', tone: 'info' })
  }

  return (
    <div ref={containerRef} className="sm:relative">
      <button
        ref={triggerRef}
        type="button"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-offset-2 ring-offset-page transition hover:ring-2 hover:ring-sand"
        aria-expanded={open}
        aria-label={t('menu.account')}
        onClick={toggle}
      >
        <Avatar name={user?.displayName} src={user?.photo || ''} />
      </button>

      {open && (
        <div className="slim-scrollbar absolute right-3 top-full z-50 mt-1 max-h-[calc(100dvh-8rem)] w-64 animate-pop overflow-y-auto rounded-3xl border border-line bg-surface p-2 shadow-lift sm:right-0 sm:mt-2">
          {!user ? (
            <ul>
              <li>
                <button type="button" className="menu-item" onClick={authenticate('login')}>
                  <LogIn size={16} aria-hidden="true" />
                  {t('auth.login')}
                </button>
              </li>
              <li>
                <button type="button" className="menu-item" onClick={authenticate('register')}>
                  <UserPlus size={16} aria-hidden="true" />
                  {t('auth.register')}
                </button>
              </li>
            </ul>
          ) : (
            <>
          <div className="flex items-center gap-3 px-3 py-3">
            <Avatar name={user.displayName} src={user.photo || ''} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{user.displayName}</p>
              <p className="truncate text-xs text-muted">@{user.username}</p>
            </div>
          </div>
          <ul className="border-t border-line pt-1">
            {links.map(({ to, labelKey, icon: Icon, badge }) => (
              <li key={to}>
                <Link to={to} className="menu-item" onClick={() => close()}>
                  <Icon size={16} aria-hidden="true" />
                  <span className="flex-1">{t(labelKey)}</span>
                  {badge > 0 && (
                    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-page">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="mt-1 border-t border-line pt-1">
            <li>
              <button type="button" className="menu-item" onClick={toggleTheme}>
                {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
                {t(dark ? 'theme.toLight' : 'theme.toDark')}
              </button>
            </li>
            <li>
              <button type="button" className="menu-item" onClick={doLogout}>
                <LogOut size={16} aria-hidden="true" />
                {t('auth.logout')}
              </button>
            </li>
          </ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
