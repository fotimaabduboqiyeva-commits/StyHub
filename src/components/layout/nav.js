import { Compass, House, LayoutGrid, Search, User } from 'lucide-react'

export const NAV_ITEMS = [
  { to: '/', labelKey: 'nav.home', icon: House },
  { to: '/explore', labelKey: 'nav.explore', icon: Compass },
  { to: '/search', labelKey: 'nav.search', icon: Search },
  { to: '/collections', labelKey: 'nav.collections', icon: LayoutGrid },
  { to: '/profile', labelKey: 'nav.profile', icon: User },
]

export const isActivePath = (pathname, to) =>
  to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`)
