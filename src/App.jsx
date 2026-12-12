import { lazy, Suspense, useMemo } from 'react'
import { Loader2 } from 'lucide-react'
import { matchPath, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import AppShell from './components/layout/AppShell.jsx'
import AdminShell from './components/layout/AdminShell.jsx'
import ScrollManager from './components/layout/ScrollManager.jsx'
import PreviewModal from './components/preview/PreviewModal.jsx'
import { PageLocationContext } from './context/PageLocationContext.jsx'
import Home from './pages/Home.jsx'
import NotFound from './pages/NotFound.jsx'

// The home feed stays in the main bundle; every other page is loaded the first time it is opened.
const Explore = lazy(() => import('./pages/Explore.jsx'))
const Category = lazy(() => import('./pages/Category.jsx'))
const Search = lazy(() => import('./pages/Search.jsx'))
const Collections = lazy(() => import('./pages/Collections.jsx'))
const BoardDetail = lazy(() => import('./pages/BoardDetail.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const People = lazy(() => import('./pages/People.jsx'))
const PublicProfile = lazy(() => import('./pages/PublicProfile.jsx'))
const Messages = lazy(() => import('./pages/Messages.jsx'))
const Admin = lazy(() => import('./pages/Admin.jsx'))

/** Shown while a page's code is downloading. */
function PageFallback() {
  return (
    <div className="flex justify-center py-24 text-muted" role="status" aria-busy="true">
      <Loader2 size={24} className="animate-spin" aria-hidden="true" />
    </div>
  )
}

// Shown behind the preview when its link is opened directly.
const HOME_LOCATION = { pathname: '/', search: '', hash: '', state: null, key: 'default' }

export default function App() {
  const location = useLocation()
  const { isAdmin } = useAuth()
  const preview = matchPath('/image/:id', location.pathname)
  const background = location.state?.background
  const pageLocation = useMemo(
    () => (preview ? background || HOME_LOCATION : location),
    [preview, background, location],
  )

  // An administrator account only has the admin area: the rest of the site is for ordinary users.
  const onAdminPage = location.pathname.startsWith('/admin')
  if (isAdmin && !onAdminPage) return <Navigate to="/admin" replace />
  if (onAdminPage) {
    return (
      <AdminShell>
        <Suspense fallback={<PageFallback />}>
          <Admin />
        </Suspense>
      </AdminShell>
    )
  }

  return (
    <PageLocationContext.Provider value={pageLocation}>
      <ScrollManager pageLocation={pageLocation} />
      <AppShell pageKey={pageLocation.pathname}>
        <Suspense fallback={<PageFallback />}>
          <Routes location={pageLocation}>
            <Route path="/" element={<Home />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/category/:slug" element={<Category />} />
            <Route path="/search" element={<Search />} />
            <Route path="/collections" element={<Collections />} />
            <Route path="/collections/:boardId" element={<BoardDetail />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/people" element={<People />} />
            <Route path="/u/:username" element={<PublicProfile />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/messages/:username" element={<Messages />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </AppShell>
      {preview && (
        <Routes>
          <Route path="/image/:id" element={<PreviewModal />} />
        </Routes>
      )}
    </PageLocationContext.Provider>
  )
}
