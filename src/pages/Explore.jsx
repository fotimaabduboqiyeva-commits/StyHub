import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import InfiniteGallery from '../components/gallery/InfiniteGallery.jsx'
import SmartImage from '../components/gallery/SmartImage.jsx'
import SortControl from '../components/ui/SortControl.jsx'
import SectionHeading from '../components/ui/SectionHeading.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { CATEGORIES } from '../data/categories.js'
import { byPopular, IMAGES, imagesInCategory, sortImages } from '../data/library.js'
import { cropUrl } from '../lib/images.js'
import { useI18n } from '../i18n/I18nContext.jsx'

const TILES = CATEGORIES.map((category) => {
  const images = imagesInCategory(category.slug).sort(byPopular)
  return { ...category, cover: images[0], count: images.length }
})

export default function Explore() {
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') === 'newest' ? 'newest' : 'popular'
  const images = useMemo(() => sortImages(IMAGES, sort), [sort])
  const { t, categoryName } = useI18n()
  useDocumentTitle(t('explore.title'))

  return (
    <div className="page-wrap pt-6 sm:pt-8">
      <header className="mb-6">
        <h1 className="text-5xl sm:text-6xl">{t('explore.title')}</h1>
        <p className="mt-2 text-muted">{t('explore.intro')}</p>
      </header>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        {TILES.map((tile) => (
          <li key={tile.slug}>
            <Link
              to={`/category/${tile.slug}`}
              className="group relative block aspect-[4/3] overflow-hidden rounded-card shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
            >
              <SmartImage src={cropUrl(tile.cover.photo, 480, 0.75)} alt="" imgClassName="group-hover:scale-[1.07]" />
              <span className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/75 via-black/20 to-transparent p-3 text-white sm:p-4">
                <span className="font-serif text-xl font-semibold leading-tight sm:text-2xl">{categoryName(tile.slug)}</span>
                <span className="text-xs text-white/85">{t('count.ideas', { count: tile.count })}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-12">
        <SectionHeading
          title={t('explore.allIdeas')}
          subtitle={t(sort === 'newest' ? 'explore.newestFirst' : 'explore.popularFirst')}
        >
          <SortControl value={sort} onChange={(value) => setParams({ sort: value }, { replace: true })} />
        </SectionHeading>
        <InfiniteGallery items={images} resetKey={`explore-${sort}`} />
      </div>
    </div>
  )
}
