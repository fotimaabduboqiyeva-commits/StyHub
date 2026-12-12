import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Bookmark, ChevronLeft, ChevronRight, Download, ExternalLink, FolderPlus, Heart, ImageOff, Share2, X } from 'lucide-react'
import Comments from './Comments.jsx'
import Masonry from '../gallery/Masonry.jsx'
import SmartImage from '../gallery/SmartImage.jsx'
import Avatar from '../ui/Avatar.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import FollowButton from '../ui/FollowButton.jsx'
import { useBackdropClose } from '../ui/Modal.jsx'
import { useStore } from '../../context/StoreContext.jsx'
import { useUI } from '../../context/UIContext.jsx'
import { useDialog } from '../../hooks/useDialog.js'
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js'
import { useImageActions } from '../../hooks/useImageActions.js'
import { useRequireLogin } from '../../hooks/useRequireLogin.js'
import { imageById, MIXED_IMAGES, similarImages } from '../../data/library.js'
import { largeSrcSet, largeUrl, originalUrl } from '../../lib/images.js'
import { fetchWebImage } from '../../lib/webSearch.js'
import { isWebId } from '../../data/webImages.js'
import { searchPath } from '../../lib/search.js'
import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

const arrow =
  'absolute z-20 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#fffdfb]/95 text-[#292522] shadow-lift transition hover:scale-105 active:scale-95'

function Details({ image }) {
  const { isLiked, isSaved, boards } = useStore()
  const { openSaveDialog } = useUI()
  const { toggleLike, toggleSave, share, download } = useImageActions()
  const requireLogin = useRequireLogin()
  const { t, formatCount, timeAgo, categoryName } = useI18n()
  const liked = isLiked(image.id)
  const saved = isSaved(image.id)
  const onBoards = boards.filter((b) => b.imageIds.includes(image.id))

  return (
    <div className="flex min-w-0 flex-col gap-5 p-5 sm:p-7">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={t(liked ? 'preview.unlike' : 'preview.like')}
          className={cx('btn-outline !px-4', liked && '!text-danger')}
          onClick={() => toggleLike(image)}
        >
          <Heart
            key={String(liked)}
            size={17}
            fill={liked ? 'currentColor' : 'none'}
            className={cx(liked && 'animate-heart')}
            aria-hidden="true"
          />
          <span>{formatCount(image.likes + (liked ? 1 : 0))}</span>
        </button>
        <button type="button" className="icon-btn border border-line" aria-label={t('preview.copyLink')} title={t('preview.share')} onClick={() => share(image)}>
          <Share2 size={17} aria-hidden="true" />
        </button>
        <button type="button" className="icon-btn border border-line" aria-label={t('preview.downloadLabel')} title={t('preview.download')} onClick={() => download(image)}>
          <Download size={17} aria-hidden="true" />
        </button>
        <a
          className="icon-btn border border-line"
          href={image.web ? image.page : originalUrl(image.photo)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={image.web ? t('web.openSource', { title: image.title }) : t('preview.originalLabel')}
          title={t('preview.original')}
        >
          <ExternalLink size={17} aria-hidden="true" />
        </a>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={saved}
          className={cx('flex-1', saved ? 'btn-primary' : 'btn-secondary')}
          onClick={() => toggleSave(image)}
        >
          <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
          {t(saved ? 'common.saved' : 'common.save')}
        </button>
        <button type="button" className="btn-outline flex-1 whitespace-nowrap" onClick={() => requireLogin() && openSaveDialog(image.id)}>
          <FolderPlus size={16} aria-hidden="true" />
          {t('preview.addToCollection')}
        </button>
      </div>

      <div>
        {image.web ? (
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-accent">{t('web.internet')}</span>
        ) : (
          <Link
            to={`/category/${image.category}`}
            className="text-xs font-bold uppercase tracking-[0.18em] text-accent hover:underline"
          >
            {categoryName(image.category)}
          </Link>
        )}
        <h2 id="preview-title" className="mt-2 break-words text-4xl leading-[1.1]">
          {image.title}
        </h2>
        {image.web ? (
          <p className="mt-3 break-words text-sm leading-relaxed text-muted">
            {image.license} ·{' '}
            <a href={image.page} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline-offset-2 hover:underline">
              {new URL(image.page).hostname}
            </a>
          </p>
        ) : (
          <>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">{image.description}</p>
            <p className="mt-2 text-xs text-muted">{t('preview.added', { time: timeAgo(image.createdAt) })}</p>
          </>
        )}
      </div>

      {onBoards.length > 0 && (
        <p className="text-sm text-muted">
          {t('count.onBoards', { count: onBoards.length })}{' '}
          {onBoards.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ', '}
              <Link to={`/collections/${b.id}`} className="font-semibold text-ink underline-offset-2 hover:underline">
                {b.name}
              </Link>
            </span>
          ))}
        </p>
      )}

      <div className="flex items-center gap-3 rounded-2xl bg-cream p-3">
        <Avatar name={image.author.name} colors={image.author.colors} size="md" />
        <div className="min-w-0 flex-1">
          <Link to={searchPath(image.author.name)} className="block truncate text-sm font-bold hover:text-accent">
            {image.author.name}
          </Link>
          {image.author.handle && <p className="truncate text-xs text-muted">@{image.author.handle}</p>}
        </div>
        {!image.web && <FollowButton author={image.author} />}
      </div>

      <ul className="flex flex-wrap gap-2 empty:hidden" aria-label={t('preview.tags')}>
        {image.tags.map((tag) => (
          <li key={tag}>
            <Link to={searchPath(tag)} className="chip !min-h-[2rem] !px-3 !text-xs">
              #{tag}
            </Link>
          </li>
        ))}
      </ul>

      <Comments key={image.id} image={image} />
    </div>
  )
}

/** Fetches an internet picture that is not known yet (reload or shared link). True while doing so. */
function useMissingWebImage(id, image) {
  const [failed, setFailed] = useState(null)
  const [, setLoaded] = useState(null)
  const missing = !image && isWebId(id)

  useEffect(() => {
    if (!missing) return undefined
    const controller = new AbortController()
    fetchWebImage(id, controller.signal)
      .then((found) => (found ? setLoaded(id) : setFailed(id)))
      .catch(() => !controller.signal.aborted && setFailed(id))
    return () => controller.abort()
  }, [id, missing])

  return missing && failed !== id
}

export default function PreviewModal() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const image = imageById(id)
  const loading = useMissingWebImage(id, image)
  const scrollRef = useRef(null)
  const touch = useRef(null)
  const { t } = useI18n()
  useDocumentTitle(image?.title ?? t('preview.notFound'))

  // The gallery the user came from drives the previous / next order.
  const list = useMemo(() => {
    const fromState = location.state?.list?.filter((x) => imageById(x))
    return fromState?.includes(id) ? fromState : MIXED_IMAGES.map((i) => i.id)
  }, [location.state, id])

  const similar = useMemo(() => (image && !image.web ? similarImages(image) : []), [image])

  const index = list.indexOf(id)
  const previousId = index > 0 ? list[index - 1] : null
  const nextId = index >= 0 && index < list.length - 1 ? list[index + 1] : null

  const go = (target) => {
    if (!target) return
    navigate(`/image/${target}`, { replace: true, state: { background: location.state?.background, list } })
  }

  const close = () => {
    if (location.state?.background) navigate(-1)
    else navigate('/', { replace: true })
  }

  const ref = useDialog({
    onClose: close,
    onKeyDown: (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target.closest?.('input, textarea, select')) return
      if (event.key === 'ArrowLeft') go(previousId)
      if (event.key === 'ArrowRight') go(nextId)
    },
  })
  const outerBackdrop = useBackdropClose(close)
  const innerBackdrop = useBackdropClose(close)

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    // If the focused control disappeared (a card or a disabled arrow), keep focus inside the dialog.
    if (ref.current && !ref.current.contains(document.activeElement)) ref.current.focus({ preventScroll: true })
  }, [id, ref])

  // Swipe between pictures on touch screens.
  const onTouchStart = (e) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const onTouchEnd = (e) => {
    if (!touch.current) return
    const dx = e.changedTouches[0].clientX - touch.current.x
    const dy = e.changedTouches[0].clientY - touch.current.y
    touch.current = null
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx > 0 ? previousId : nextId)
  }

  return createPortal(
    <div className="fixed inset-0 z-50 animate-fade bg-[#140f0c]/70 backdrop-blur-sm">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={image ? image.title : t('preview.notFound')}
        tabIndex={-1}
        className="h-full outline-none"
      >
        <div ref={scrollRef} className="h-full overflow-y-auto overscroll-contain" {...outerBackdrop}>
          <div className="mx-auto max-w-6xl sm:px-4 sm:py-6 lg:max-w-[76rem] lg:px-16" {...innerBackdrop}>
            <div className="relative min-h-screen animate-pop bg-page shadow-lift sm:min-h-0 sm:rounded-[2rem]">
              <div className="sticky top-0 z-30 flex h-0 justify-end">
                <button
                  type="button"
                  data-autofocus
                  className="icon-btn mr-3 mt-3 border border-line bg-surface shadow-soft hover:bg-cream"
                  aria-label={t('preview.close')}
                  onClick={close}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>

              {loading ? (
                <div role="status" className="p-6 pt-16">
                  <span className="sr-only">{t('web.loading')}</span>
                  <span aria-hidden="true" className="skeleton block h-96 rounded-card" />
                </div>
              ) : !image ? (
                <div className="p-6 pt-16">
                  <EmptyState
                    icon={ImageOff}
                    title={t('preview.unavailableTitle')}
                    message={t('preview.unavailableMessage')}
                  >
                    <button type="button" className="btn-primary" onClick={() => navigate('/explore')}>
                      {t('common.exploreIdeas')}
                    </button>
                  </EmptyState>
                </div>
              ) : (
                <>
                  <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                    <div className="min-w-0 bg-cream p-3 pt-16 sm:rounded-t-[2rem] sm:p-5 sm:pt-16 lg:rounded-l-[2rem] lg:rounded-tr-none lg:pt-5">
                      <div
                        className="relative mx-auto w-full overflow-hidden rounded-card lg:sticky lg:top-5"
                        // Never taller than 82% of the viewport, whatever the photo's shape.
                        style={{ maxWidth: `calc(82vh / ${image.naturalRatio})` }}
                        onTouchStart={onTouchStart}
                        onTouchEnd={onTouchEnd}
                      >
                        <div style={{ aspectRatio: `1 / ${image.naturalRatio}` }}>
                          <SmartImage
                            key={image.id}
                            eager
                            src={largeUrl(image.photo)}
                            lowSrc={largeUrl(image.photo, 320)}
                            fallbackSrc={largeUrl(image.photo, 640)}
                            srcSet={largeSrcSet(image.photo)}
                            sizes="(min-width: 1024px) 42rem, 100vw"
                            alt={image.title}
                          />
                        </div>
                        {previousId && (
                          <button type="button" className={cx(arrow, 'bottom-3 left-3 lg:hidden')} aria-label={t('preview.previous')} onClick={() => go(previousId)}>
                            <ChevronLeft size={22} aria-hidden="true" />
                          </button>
                        )}
                        {nextId && (
                          <button type="button" className={cx(arrow, 'bottom-3 right-3 lg:hidden')} aria-label={t('preview.next')} onClick={() => go(nextId)}>
                            <ChevronRight size={22} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="min-w-0 lg:pt-10">
                      <Details image={image} />
                    </div>
                  </div>

                  {similar.length > 0 && (
                    <section className="border-t border-line px-4 pb-8 pt-7 sm:px-7">
                      <h3 className="section-title mb-5">{t('preview.moreLikeThis')}</h3>
                      <Masonry key={image.id} items={similar} listIds={similar.map((i) => i.id)} />
                    </section>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {previousId && image && (
          <button type="button" className={cx(arrow, 'left-3 top-1/2 hidden -translate-y-1/2 lg:inline-flex xl:left-6')} aria-label={t('preview.previous')} onClick={() => go(previousId)}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
        )}
        {nextId && image && (
          <button type="button" className={cx(arrow, 'right-3 top-1/2 hidden -translate-y-1/2 lg:inline-flex xl:right-6')} aria-label={t('preview.next')} onClick={() => go(nextId)}>
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
