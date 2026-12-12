import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Bookmark,
  Camera,
  Heart,
  KeyRound,
  LayoutGrid,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  UserMinus,
  UserRound,
  Users,
} from 'lucide-react'
import InfiniteGallery from '../components/gallery/InfiniteGallery.jsx'
import BoardCard from '../components/boards/BoardCard.jsx'
import Avatar from '../components/ui/Avatar.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import FollowButton from '../components/ui/FollowButton.jsx'
import UserGrid, { GRID } from '../components/people/UserGrid.jsx'
import SmartImage from '../components/gallery/SmartImage.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useRealtime } from '../context/RealtimeContext.jsx'
import { useStore } from '../context/StoreContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { useUI } from '../context/UIContext.jsx'
import { useBoardActions } from '../hooks/useBoardActions.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useErrorText } from '../hooks/useErrorText.js'
import { useImageLink } from '../hooks/useImageLink.js'
import { usePagedList } from '../hooks/usePagedList.js'
import { api } from '../lib/api.js'
import { preparePhoto } from '../lib/photo.js'
import { AUTHORS, authorById } from '../data/authors.js'
import { byPopular, IMAGES, imagesByIds } from '../data/library.js'
import { cropUrl } from '../lib/images.js'
import { searchPath } from '../lib/search.js'
import { cx } from '../lib/format.js'
import { useI18n } from '../i18n/I18nContext.jsx'
import { msg } from '../i18n/core.js'

const TABS = [
  { id: 'saved', labelKey: 'profile.tab.saved' },
  { id: 'liked', labelKey: 'profile.tab.liked' },
  { id: 'boards', labelKey: 'profile.tab.boards' },
  { id: 'followers', labelKey: 'profile.tab.followers' },
  { id: 'following', labelKey: 'profile.tab.following' },
]

/** A demo creator with what there is to know about them: bio, topics, numbers and a few pictures. */
function AuthorCard({ author }) {
  const { t, categoryName } = useI18n()
  const works = IMAGES.filter((i) => i.authorId === author.id).sort(byPopular)
  const likes = works.reduce((sum, i) => sum + i.likes, 0)
  const topics = new Map()
  works.forEach((i) => topics.set(i.category, (topics.get(i.category) || 0) + 1))
  const mainTopics = [...topics].sort((a, b) => b[1] - a[1]).slice(0, 3)
  const linkFor = useImageLink()
  const ids = works.map((i) => i.id)

  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-3xl border border-line bg-surface p-5 shadow-soft">
      <div className="flex items-center gap-3">
        <Avatar name={author.name} colors={author.colors} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-2xl leading-tight">{author.name}</h3>
          <p className="truncate text-xs text-muted">@{author.handle}</p>
        </div>
      </div>
      <p className="text-sm text-muted">{t(`author.${author.id}.bio`)}</p>
      <p className="text-xs font-semibold">
        {t('count.ideas', { count: works.length })} · {t('count.totalLikes', { count: likes })}
      </p>
      <ul className="flex flex-wrap gap-1.5" aria-label={t('profile.topics')}>
        {mainTopics.map(([slug]) => (
          <li key={slug}>
            <Link to={`/category/${slug}`} className="chip !min-h-[1.75rem] !px-2.5 !text-xs">
              {categoryName(slug)}
            </Link>
          </li>
        ))}
      </ul>
      <ul className="grid flex-1 grid-cols-3 content-start gap-2">
        {works.slice(0, 3).map((image) => (
          <li key={image.id} className="aspect-square overflow-hidden rounded-2xl">
            <Link {...linkFor(image.id, ids)} className="block h-full" aria-label={t('pin.open', { title: image.title })}>
              <SmartImage src={cropUrl(image.photo, 240, 1)} alt="" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to={searchPath(author.name)} className="rounded-full text-sm font-bold text-accent hover:underline">
          {t('profile.viewIdeas')}
        </Link>
        <FollowButton author={author} />
      </div>
    </li>
  )
}

/** Real people who follow me, with "Follow back" and "Remove follower". */
function Followers() {
  const { t } = useI18n()
  const { openConfirm } = useUI()
  const { toast } = useToast()
  const { refreshCounters, subscribe } = useRealtime()
  const errorText = useErrorText()
  const list = usePagedList((offset, limit) => `/me/followers?limit=${limit}&offset=${offset}`)
  const { reload } = list

  // Someone followed or unfollowed while this list is open.
  useEffect(
    () => subscribe((frame) => (frame.type === 'follow' || frame.type === 'unfollow') && reload()),
    [subscribe, reload],
  )

  const remove = (user) =>
    openConfirm({
      title: msg('profile.removeFollowerTitle', { name: user.displayName }),
      message: msg('profile.removeFollowerMessage'),
      confirmLabel: msg('profile.removeFollower'),
      onConfirm: async () => {
        try {
          await api(`/me/followers/${user.id}`, { method: 'DELETE' })
          list.removeItem(user.id)
          refreshCounters()
          toast(msg('profile.followerRemoved', { name: user.displayName }), { key: 'follower' })
        } catch (error) {
          toast(errorText(error), { key: 'follower', tone: 'info' })
        }
      },
    })

  return (
    <UserGrid
      list={list}
      empty={{
        icon: Users,
        title: t('profile.followersEmptyTitle'),
        message: t('profile.followersEmptyMessage'),
      }}
      extra={(user) => (
        <button type="button" className="btn-ghost !px-3 !text-danger" onClick={() => remove(user)}>
          <UserMinus size={15} aria-hidden="true" />
          {t('profile.removeFollower')}
        </button>
      )}
    />
  )
}

/** Real people I follow first, then the demo creators I follow, then some to discover. */
function Following({ ids }) {
  const { t } = useI18n()
  const list = usePagedList((offset, limit) => `/me/following?limit=${limit}&offset=${offset}`)
  const followed = ids.map(authorById).filter(Boolean)
  const others = AUTHORS.filter((a) => !ids.includes(a.id))
  const nothing = !list.loading && !list.error && !list.items.length && !followed.length

  return (
    <div className="space-y-10">
      {nothing ? (
        <EmptyState icon={Users} title={t('profile.followingEmptyTitle')} message={t('profile.followingEmptyMessage')}>
          <Link to="/people" className="btn-primary">
            {t('people.title')}
          </Link>
        </EmptyState>
      ) : (
        <>
          {(list.loading || list.error || list.items.length > 0) && (
            <UserGrid list={list} empty={{ icon: Users, title: '', message: '' }} />
          )}
          {followed.length > 0 && (
            <section>
              <h2 className="mb-4 text-3xl">{t('profile.followedCreators')}</h2>
              <ul className={GRID}>
                {followed.map((a) => (
                  <AuthorCard key={a.id} author={a} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {others.length > 0 && (
        <section>
          <h2 className="mb-4 text-3xl">{t('profile.discover')}</h2>
          <ul className={GRID}>
            {others.slice(0, 6).map((a) => (
              <AuthorCard key={a.id} author={a} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** The big profile picture. Picking a new photo saves it at once (PATCH /api/me). */
function PhotoButton({ user }) {
  const { updateProfile } = useAuth()
  const { toast } = useToast()
  const { t } = useI18n()
  const errorText = useErrorText()
  const [processing, setProcessing] = useState(false)
  const fileRef = useRef(null)
  const label = t(user.photo ? 'photo.changeProfile' : 'photo.addProfile')
  const notify = (message, options) => toast(message, { key: 'photo', ...options })

  const store = async (photo) => {
    try {
      await updateProfile({ photo })
      return true
    } catch (error) {
      notify(error.code === 'payload_too_large' ? msg('photo.tooLarge') : errorText(error), { tone: 'info' })
      return false
    }
  }

  const changePhoto = async (file) => {
    setProcessing(true)
    try {
      const photo = await preparePhoto(file)
      const previous = user.photo || null
      if (await store(photo)) {
        notify(msg('photo.updated'), { action: { label: msg('common.undo'), onClick: () => store(previous) } })
      }
    } catch (error) {
      notify(msg(error.i18nKey ?? 'photo.unreadable'), { tone: 'info' })
    }
    setProcessing(false)
  }

  return (
    <>
      <button
        type="button"
        className="relative rounded-full transition hover:opacity-90"
        aria-label={label}
        title={label}
        disabled={processing}
        aria-busy={processing}
        onClick={() => fileRef.current.click()}
      >
        <Avatar name={user.displayName} src={user.photo || ''} size="xl" className="shadow-lift" />
        <span className="absolute bottom-0 right-0 inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-page bg-ink text-page shadow-soft">
          {processing ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <Camera size={16} aria-hidden="true" />
          )}
        </span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const photoFile = e.target.files[0]
          // Lets the same file be chosen again.
          e.target.value = ''
          if (photoFile) changePhoto(photoFile)
        }}
      />
    </>
  )
}

function Guest() {
  const { loading } = useAuth()
  const { openAuth } = useUI()
  const { t } = useI18n()

  return (
    <div className="page-wrap pt-6 sm:pt-8">
      <EmptyState icon={UserRound} headingLevel={1} title={t('profile.noneTitle')} message={t('profile.noneMessage')}>
        {!loading && (
          <>
            <button type="button" className="btn-primary" onClick={() => openAuth('login')}>
              {t('auth.login')}
            </button>
            <button type="button" className="btn-outline" onClick={() => openAuth('register')}>
              {t('auth.register')}
            </button>
          </>
        )}
      </EmptyState>
    </div>
  )
}

export default function Profile() {
  const { user } = useAuth()
  const { t } = useI18n()
  useDocumentTitle(user?.displayName ?? t('nav.profile'))
  return user ? <ProfileView user={user} /> : <Guest />
}

function ProfileView({ user }) {
  const { saved, liked, boards, following } = useStore()
  const { counters } = useRealtime()
  const { logout } = useAuth()
  const { openProfileForm, openConfirm, openChangePassword, openDeleteAccount } = useUI()
  const { toast } = useToast()
  const { createBoard } = useBoardActions()
  const { t, num } = useI18n()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((item) => item.id === params.get('tab')) ? params.get('tab') : 'saved'

  const confirmLogout = () =>
    openConfirm({
      title: msg('auth.logoutTitle'),
      message: msg('auth.logoutMessage'),
      confirmLabel: msg('auth.logout'),
      onConfirm: async () => {
        await logout()
        toast(msg('auth.loggedOut'), { key: 'auth', tone: 'info' })
      },
    })

  const counts = {
    saved: saved.length,
    liked: liked.length,
    boards: boards.length,
    followers: counters.followers,
    following: counters.following + following.length,
  }
  const select = (id) => setParams({ tab: id }, { replace: true })

  const onTabKey = (event) => {
    const index = TABS.findIndex((item) => item.id === tab)
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }
    if (!(event.key in moves)) return
    event.preventDefault()
    const next = TABS[(moves[event.key] + TABS.length) % TABS.length]
    select(next.id)
    document.getElementById(`tab-${next.id}`)?.focus()
  }

  const gallery = (ids, key, empty) =>
    ids.length ? (
      <InfiniteGallery items={imagesByIds(ids)} resetKey={key} />
    ) : (
      <EmptyState icon={empty.icon} title={empty.title} message={empty.message}>
        <Link to="/explore" className="btn-primary">
          {t('common.exploreIdeas')}
        </Link>
      </EmptyState>
    )

  return (
    <div className="page-wrap pt-6 sm:pt-8">
      <header className="flex flex-col items-center text-center">
        <PhotoButton user={user} />
        <h1 className="mt-4 max-w-full break-words text-5xl">{user.displayName}</h1>
        <p className="mt-1 text-sm text-muted">@{user.username}</p>
        {user.bio && <p className="mt-3 max-w-lg break-words leading-relaxed">{user.bio}</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn-outline" onClick={() => openProfileForm()}>
            <Pencil size={15} aria-hidden="true" />
            {t('profile.edit')}
          </button>
          <button type="button" className="btn-outline" onClick={() => openChangePassword()}>
            <KeyRound size={15} aria-hidden="true" />
            {t(user.hasPassword === false ? 'account.password.setTitle' : 'account.password.title')}
          </button>
          <button type="button" className="btn-outline" onClick={confirmLogout}>
            <LogOut size={15} aria-hidden="true" />
            {t('auth.logout')}
          </button>
          <button type="button" className="btn-ghost !text-danger" onClick={() => openDeleteAccount()}>
            <Trash2 size={15} aria-hidden="true" />
            {t('account.delete.title')}
          </button>
        </div>
        <ul
          className="mt-7 grid w-full max-w-xl grid-cols-6 gap-2 sm:grid-cols-5 [&>li]:col-span-2 sm:[&>li]:col-span-1 [&>li:nth-child(n+4)]:col-span-3 sm:[&>li:nth-child(n+4)]:col-span-1"
          aria-label={t('profile.statistics')}
        >
          {TABS.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="w-full rounded-2xl bg-cream px-1 py-3 transition hover:bg-beige"
                onClick={() => select(item.id)}
              >
                <span className="block font-serif text-3xl font-semibold leading-none">{num(counts[item.id])}</span>
                <span className="mt-1 block truncate text-xs font-semibold text-muted">{t(item.labelKey)}</span>
              </button>
            </li>
          ))}
        </ul>
      </header>

      <div
        role="tablist"
        aria-label={t('profile.sections')}
        onKeyDown={onTabKey}
        className="no-scrollbar mx-auto mb-7 mt-9 flex max-w-xl overflow-x-auto border-b border-line"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls="profile-panel"
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => select(item.id)}
            className={cx(
              // Narrow phones get slightly smaller text so longer labels stay on one line.
              '-mb-px flex-auto shrink-0 whitespace-nowrap border-b-2 px-0.5 pb-3 pt-2 text-[13px] font-bold transition xs:px-1 xs:text-sm',
              tab === item.id ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      <div id="profile-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'saved' &&
          gallery(saved, 'profile-saved', {
            icon: Bookmark,
            title: t('profile.savedEmptyTitle'),
            message: t('profile.savedEmptyMessage'),
          })}
        {tab === 'liked' &&
          gallery(liked, 'profile-liked', {
            icon: Heart,
            title: t('profile.likedEmptyTitle'),
            message: t('profile.likedEmptyMessage'),
          })}
        {tab === 'boards' &&
          (boards.length ? (
            <>
              <div className="mb-4 flex justify-end">
                <button type="button" className="btn-primary" onClick={createBoard}>
                  <Plus size={16} aria-hidden="true" />
                  {t('board.new')}
                </button>
              </div>
              <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3 2xl:grid-cols-4">
                {boards.map((board) => (
                  <li key={board.id} className="min-w-0">
                    <BoardCard board={board} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState icon={LayoutGrid} title={t('profile.boardsEmptyTitle')} message={t('profile.boardsEmptyMessage')}>
              <button type="button" className="btn-primary" onClick={createBoard}>
                <Plus size={16} aria-hidden="true" />
                {t('board.createButton')}
              </button>
            </EmptyState>
          ))}
        {tab === 'followers' && <Followers />}
        {tab === 'following' && <Following ids={following} />}
      </div>
    </div>
  )
}
