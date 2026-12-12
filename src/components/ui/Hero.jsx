import { Link } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import SmartImage from '../gallery/SmartImage.jsx'
import { useBoardActions } from '../../hooks/useBoardActions.js'
import { useImageLink } from '../../hooks/useImageLink.js'
import { imagesByIds, IMAGES } from '../../data/library.js'
import { cardSrcSet, cropUrl } from '../../lib/images.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { CATEGORIES } from '../../data/categories.js'

const HERO_IDS = ['1615874959474', '1581044777550', '1533105079780']

const FRAMES = [
  { className: 'mt-10 sm:mt-14', ratio: 1.45, delay: '0s' },
  { className: '', ratio: 1.65, delay: '-2.3s' },
  { className: 'mt-16 sm:mt-24', ratio: 1.4, delay: '-4.6s' },
]

export default function Hero() {
  const { createBoard } = useBoardActions()
  const linkFor = useImageLink()
  const { t } = useI18n()
  const images = imagesByIds(HERO_IDS)

  return (
    <section className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-beige via-cream to-beige sm:rounded-[2.5rem]">
      <span aria-hidden="true" className="absolute -left-24 -top-24 -z-10 h-72 w-72 rounded-full bg-sand/30 blur-3xl" />
      <div className="grid items-center gap-8 p-6 sm:p-10 xl:grid-cols-[1.1fr_1fr] xl:gap-12 xl:p-14">
        <div className="text-center xl:text-left">
          <h1 className="font-semibold leading-[0.98]">
            <span className="mb-3 block font-sans text-sm font-bold tracking-[0.42em] text-accent">STYLEHUB —</span>{' '}
            <span className="block text-[2.9rem] sm:text-6xl 2xl:text-7xl">
              {t('hero.discover')} {t('hero.create')}{' '}
              <em className="font-medium text-accent">{t('hero.inspire')}</em>
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-muted sm:text-lg xl:mx-0">
            {t('hero.subtitle')}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3 xl:justify-start">
            <Link to="/explore" className="btn-primary !min-h-[3rem] !px-7">
              {t('hero.explore')}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <button type="button" className="btn-ghost !min-h-[3rem] border border-sand" onClick={createBoard}>
              <Plus size={17} aria-hidden="true" />
              {t('board.start')}
            </button>
          </div>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
            {t('count.ideas', { count: IMAGES.length })} · {t('count.categories', { count: CATEGORIES.length })}
          </p>
        </div>
        <ul className="mx-auto grid w-full max-w-xl grid-cols-3 items-start gap-3 sm:gap-4">
          {images.map((image, i) => (
            <li key={image.id} className={FRAMES[i].className}>
              <div className="animate-float" style={{ animationDelay: FRAMES[i].delay }}>
                <Link
                  {...linkFor(image.id, HERO_IDS)}
                  aria-label={t('pin.open', { title: image.title })}
                  className="group block overflow-hidden shadow-lift"
                  style={{ aspectRatio: `1 / ${FRAMES[i].ratio}`, borderRadius: '999px 999px 1.25rem 1.25rem' }}
                >
                  <SmartImage
                    eager
                    src={cropUrl(image.photo, 480, FRAMES[i].ratio)}
                    srcSet={cardSrcSet(image.photo, FRAMES[i].ratio)}
                    sizes="(min-width: 1280px) 14vw, 30vw"
                    alt=""
                    imgClassName="group-hover:scale-105"
                  />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
