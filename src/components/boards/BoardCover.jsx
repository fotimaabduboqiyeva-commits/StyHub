import { Images } from 'lucide-react'
import SmartImage from '../gallery/SmartImage.jsx'
import { imagesByIds } from '../../data/library.js'
import { cropUrl } from '../../lib/images.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

function Tile({ image, ratio, width }) {
  if (!image) return <span className="block h-full w-full bg-beige/70" />
  return <SmartImage src={cropUrl(image.photo, width, ratio)} alt="" imgClassName="group-hover:scale-[1.04]" />
}

/** One large picture beside two stacked ones, taken from the newest items on the board. */
export default function BoardCover({ imageIds }) {
  const [first, second, third] = imagesByIds(imageIds.slice(0, 3))
  const { t } = useI18n()

  if (!first) {
    return (
      <span className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-card bg-beige/70 text-muted">
        <Images size={28} strokeWidth={1.4} aria-hidden="true" />
        <span className="text-xs font-semibold">{t('board.noIdeas')}</span>
      </span>
    )
  }

  return (
    <span className="grid aspect-[4/3] w-full grid-cols-3 grid-rows-2 gap-1 overflow-hidden rounded-card bg-surface">
      <span className="col-span-2 row-span-2 block min-h-0">
        <Tile image={first} ratio={1.125} width={480} />
      </span>
      <span className="block min-h-0">
        <Tile image={second} ratio={1.125} width={240} />
      </span>
      <span className="block min-h-0">
        <Tile image={third} ratio={1.125} width={240} />
      </span>
    </span>
  )
}
