import { memo } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, FolderPlus, Heart, X } from 'lucide-react'
import SmartImage from './SmartImage.jsx'
import Avatar from '../ui/Avatar.jsx'
import { useImageFlags } from '../../context/StoreContext.jsx'
import { useUI } from '../../context/UIContext.jsx'
import { useImageActions } from '../../hooks/useImageActions.js'
import { useImageLink } from '../../hooks/useImageLink.js'
import { useRequireLogin } from '../../hooks/useRequireLogin.js'
import { cardSrcSet, cropUrl } from '../../lib/images.js'
import { searchPath } from '../../lib/search.js'
import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

const CARD_SIZES = '(min-width: 1440px) 18vw, (min-width: 1024px) 24vw, (min-width: 640px) 31vw, 47vw'

const floating =
  'pin-reveal inline-flex h-9 items-center justify-center gap-1.5 rounded-full shadow-soft backdrop-blur transition duration-200 active:scale-95'
const light = 'bg-[#fffdfb]/90 text-[#292522] hover:bg-[#fffdfb]'
const solid = 'bg-[#292522] text-[#faf8f5] hover:bg-[#3d352f]'

function PinCard({ image, list, ratio = image.ratio, board, meta, sizes = CARD_SIZES, eager }) {
  // Only this picture's flags: liking one card does not re-render the others.
  const { liked, saved } = useImageFlags(image.id)
  const { openSaveDialog } = useUI()
  const { toggleLike, toggleSave, removeFromBoard } = useImageActions()
  const requireLogin = useRequireLogin()
  const linkFor = useImageLink()
  const { t, formatCount } = useI18n()
  const likes = image.likes + (liked ? 1 : 0)
  const link = linkFor(image.id, list)

  return (
    <article className="group relative min-w-0">
      <div
        className="pin-media relative overflow-hidden rounded-card bg-beige shadow-soft transition duration-300 hover:-translate-y-0.5 hover:shadow-lift has-[>a:focus-visible]:ring-[3px] has-[>a:focus-visible]:ring-accent has-[>a:focus-visible]:ring-offset-2 has-[>a:focus-visible]:ring-offset-page"
        style={{ aspectRatio: `1 / ${ratio}` }}
      >
        <Link {...link} className="absolute inset-0 block rounded-card" aria-label={t('pin.open', { title: image.title })}>
          <SmartImage
            src={cropUrl(image.photo, 480, ratio)}
            srcSet={cardSrcSet(image.photo, ratio)}
            sizes={sizes}
            alt=""
            eager={eager}
            imgClassName="group-hover:scale-[1.05]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/30 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          />
        </Link>
        {board && (
          <button
            type="button"
            className={cx(floating, light, 'absolute left-2 top-2 w-9')}
            aria-label={t('pin.removeFromBoard', { title: image.title, board: board.name })}
            title={t('pin.removeFromBoardTitle')}
            onClick={() => removeFromBoard(board, image)}
          >
            <X size={17} aria-hidden="true" />
          </button>
        )}

        <div className="absolute right-2 top-2 flex gap-1.5">
          <button
            type="button"
            className={cx(floating, light, 'w-9')}
            data-active={false}
            aria-label={t('pin.addToBoard', { title: image.title })}
            title={t('pin.addToBoardTitle')}
            onClick={() => requireLogin() && openSaveDialog(image.id)}
          >
            <FolderPlus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={cx(floating, saved ? solid : light, 'min-w-[2.25rem] px-2.5 text-xs font-bold xl:px-3.5')}
            data-active={saved}
            aria-pressed={saved}
            aria-label={t(saved ? 'pin.unsave' : 'pin.save', { title: image.title })}
            title={t(saved ? 'pin.savedTitle' : 'pin.quickSave')}
            onClick={() => toggleSave(image)}
          >
            <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
            <span className="hidden xl:inline">{t(saved ? 'common.saved' : 'common.save')}</span>
          </button>
        </div>

        <button
          type="button"
          className={cx(floating, light, 'absolute bottom-2 right-2 w-9', liked && '!text-[#b3362c]')}
          data-active={liked}
          aria-pressed={liked}
          aria-label={t(liked ? 'pin.unlike' : 'pin.like', { title: image.title })}
          title={t(liked ? 'pin.unlikeTitle' : 'pin.likeTitle')}
          onClick={() => toggleLike(image)}
        >
          <Heart
            key={String(liked)}
            size={17}
            fill={liked ? 'currentColor' : 'none'}
            className={cx(liked && 'animate-heart')}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="px-1 pt-2.5">
        <h3 className="truncate font-sans text-sm font-semibold">
          <Link {...link} className="rounded hover:text-accent" title={image.title}>
            {image.title}
          </Link>
        </h3>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          <Link
            to={searchPath(image.author.name)}
            className="flex min-w-0 items-center gap-1.5 rounded-full py-0.5 hover:text-ink"
          >
            <Avatar name={image.author.name} colors={image.author.colors} size="xs" />
            <span className="truncate">{image.author.name}</span>
          </Link>
          <span className="ml-auto flex shrink-0 items-center gap-1">
            <Heart size={12} aria-hidden="true" />
            <span>{formatCount(likes)}</span>
            <span className="sr-only">{t('count.likesWord', { count: likes })}</span>
          </span>
        </div>
        {(meta || image.license) && <p className="mt-0.5 truncate text-xs text-muted">{meta || image.license}</p>}
      </div>
    </article>
  )
}

export default memo(PinCard)
