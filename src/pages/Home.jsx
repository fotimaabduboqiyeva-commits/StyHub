import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import Hero from '../components/ui/Hero.jsx'
import CategoryPills from '../components/ui/CategoryPills.jsx'
import SectionHeading from '../components/ui/SectionHeading.jsx'
import Rail from '../components/gallery/Rail.jsx'
import PinCard from '../components/gallery/PinCard.jsx'
import Masonry from '../components/gallery/Masonry.jsx'
import InfiniteGallery from '../components/gallery/InfiniteGallery.jsx'
import { useStore } from '../context/StoreContext.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { MIXED_IMAGES, RECENT_IMAGES, recommendImages, TRENDING_IMAGES } from '../data/library.js'
import { useI18n } from '../i18n/I18nContext.jsx'

const TRENDING_IDS = TRENDING_IMAGES.map((i) => i.id)
const RECENT_IDS = RECENT_IMAGES.map((i) => i.id)
const RAIL_SIZES = '260px'

function SeeAll({ to, children }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 rounded-full text-sm font-bold text-accent hover:underline">
      {children}
      <ArrowRight size={15} aria-hidden="true" />
    </Link>
  )
}

export default function Home() {
  const { liked, saved } = useStore()
  const { t, list, timeAgo, categoryName } = useI18n()
  // Taken once per visit so cards do not shuffle away while you like and save them.
  const [recommended] = useState(() => recommendImages(liked, saved, 10))
  useDocumentTitle()

  const reason = recommended.interests.length
    ? t('home.basedOn', { list: list(recommended.interests.map(categoryName)) })
    : t('home.mix')

  return (
    <div className="page-wrap space-y-12 pt-5 sm:space-y-16 sm:pt-7">
      <div className="space-y-6">
        <Hero />
        <CategoryPills />
      </div>

      <Rail
        title={t('home.trendingTitle')}
        subtitle={t('home.trendingSubtitle')}
        action={<SeeAll to="/explore?sort=popular">{t('home.seePopular')}</SeeAll>}
      >
        {TRENDING_IMAGES.map((image, i) => (
          <li key={image.id} className="relative w-[13.5rem] shrink-0 snap-start sm:w-64">
            <PinCard image={image} list={TRENDING_IDS} ratio={1.3} sizes={RAIL_SIZES} meta={t('home.rank', { rank: i + 1 })} />
          </li>
        ))}
      </Rail>

      <section>
        <SectionHeading title={t('home.recommended')} subtitle={reason} />
        <Masonry items={recommended.images} />
      </section>

      <Rail
        title={t('home.recentTitle')}
        subtitle={t('home.recentSubtitle')}
        action={<SeeAll to="/explore?sort=newest">{t('home.seeNewest')}</SeeAll>}
      >
        {RECENT_IMAGES.map((image) => (
          <li key={image.id} className="w-48 shrink-0 snap-start sm:w-56">
            <PinCard image={image} list={RECENT_IDS} ratio={1.1} sizes={RAIL_SIZES} meta={t('home.added', { time: timeAgo(image.createdAt) })} />
          </li>
        ))}
      </Rail>

      <section>
        <SectionHeading title={t('home.galleryTitle')} subtitle={t('home.gallerySubtitle')} />
        <InfiniteGallery items={MIXED_IMAGES} resetKey="home" />
      </section>
    </div>
  )
}
