import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, SearchX } from 'lucide-react'
import InfiniteGallery from '../components/gallery/InfiniteGallery.jsx'
import SmartImage from '../components/gallery/SmartImage.jsx'
import SortControl from '../components/ui/SortControl.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import NotFound from './NotFound.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { categoryBySlug } from '../data/categories.js'
import { byPopular, imagesInCategory, sortImages, topTags } from '../data/library.js'
import { largeUrl } from '../lib/images.js'
import { cx } from '../lib/format.js'
import { useI18n } from '../i18n/I18nContext.jsx'

function CategoryView({ category }) {
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') === 'newest' ? 'newest' : 'popular'
  const tag = params.get('tag') || ''
  const all = useMemo(() => imagesInCategory(category.slug), [category.slug])
  const tags = useMemo(() => topTags(all, 12), [all])
  const cover = useMemo(() => [...all].sort(byPopular)[0], [all])
  const images = useMemo(
    () => sortImages(tag ? all.filter((i) => i.tags.includes(tag)) : all, sort),
    [all, tag, sort],
  )
  const { t, categoryName } = useI18n()
  const name = categoryName(category.slug)
  useDocumentTitle(name)

  const update = (next) => {
    const merged = { sort, tag, ...next }
    setParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v)), { replace: true })
  }

  return (
    <div className="page-wrap pt-5 sm:pt-7">
      <header className="relative overflow-hidden rounded-[2rem]">
        <div className="absolute inset-0">
          <SmartImage eager src={largeUrl(cover.photo, 1280)} alt="" />
        </div>
        <div className="relative flex min-h-[13rem] flex-col justify-end bg-gradient-to-t from-black/80 via-black/45 to-black/15 p-6 text-white sm:min-h-[17rem] sm:p-9">
          <Link to="/explore" className="mb-auto inline-flex w-fit items-center gap-1.5 rounded-full bg-black/45 px-3.5 py-2 text-xs font-bold backdrop-blur hover:bg-black/65">
            <ArrowLeft size={14} aria-hidden="true" />
            {t('category.back')}
          </Link>
          <h1 className="mt-6 text-5xl sm:text-6xl">{name}</h1>
          <p className="mt-1 text-sm text-white/90 sm:text-base">{t(`category.${category.slug}.tagline`)}</p>
          <p className="mt-1 text-xs font-bold uppercase tracking-[0.18em] text-white/85">
            {t('count.ideas', { count: all.length })}
          </p>
        </div>
      </header>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label={t('category.filterTag')}
          className="no-scrollbar -mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1"
        >
          {['', ...tags].map((value) => (
            <button
              key={value || 'all'}
              type="button"
              aria-pressed={tag === value}
              className={cx('chip', tag === value && 'chip-active')}
              onClick={() => update({ tag: value })}
            >
              {value ? `#${value}` : t('category.all')}
            </button>
          ))}
        </div>
        <SortControl value={sort} onChange={(value) => update({ sort: value })} />
      </div>

      <div className="mt-6">
        {images.length ? (
          <InfiniteGallery items={images} pageSize={14} resetKey={`${category.slug}-${tag}-${sort}`} />
        ) : (
          <EmptyState
            icon={SearchX}
            title={t('category.emptyTitle')}
            message={t('category.emptyMessage', { name, tag })}
          >
            <button type="button" className="btn-primary" onClick={() => update({ tag: '' })}>
              {t('category.showAll', { name })}
            </button>
          </EmptyState>
        )}
      </div>
    </div>
  )
}

export default function Category() {
  const { slug } = useParams()
  const category = categoryBySlug(slug)
  return category ? <CategoryView key={category.slug} category={category} /> : <NotFound />
}
