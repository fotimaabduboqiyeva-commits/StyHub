import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SearchX, TrendingUp, Users } from 'lucide-react'
import InfiniteGallery from '../components/gallery/InfiniteGallery.jsx'
import Masonry from '../components/gallery/Masonry.jsx'
import CategoryPills from '../components/ui/CategoryPills.jsx'
import WebResults from '../components/search/WebResults.jsx'
import SortControl, { SORT_OPTIONS } from '../components/ui/SortControl.jsx'
import SectionHeading from '../components/ui/SectionHeading.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { useStore } from '../context/StoreContext.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { CATEGORIES } from '../data/categories.js'
import { sortImages, TRENDING_IMAGES, TRENDING_TERMS } from '../data/library.js'
import { searchImages, searchPath } from '../lib/search.js'
import { cx } from '../lib/format.js'
import { useI18n } from '../i18n/I18nContext.jsx'
import { msg } from '../i18n/core.js'

const OPTIONS = [{ value: 'relevance', label: msg('sort.relevance') }, ...SORT_OPTIONS]

function TrendingTerms() {
  return (
    <ul className="flex flex-wrap gap-2">
      {TRENDING_TERMS.map((term) => (
        <li key={term}>
          <Link to={searchPath(term)} className="chip">
            <TrendingUp size={14} className="text-accent" aria-hidden="true" />
            {term}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function SearchLanding() {
  const { t } = useI18n()

  return (
    <div className="space-y-10">
      {/* No visible page header; the heading stays for screen readers. */}
      <h1 className="sr-only">{t('search.title')}</h1>

      {/* !mt-0: the hidden heading must not push the first section down. */}
      <section className="!mt-0">
        <SectionHeading title={t('search.trendingTerms')} />
        <TrendingTerms />
        <Link to="/people" className="btn-outline mt-4">
          <Users size={16} aria-hidden="true" />
          {t('people.findPeople')}
        </Link>
      </section>

      <section>
        <SectionHeading title={t('search.popularNow')} />
        <Masonry items={TRENDING_IMAGES.slice(0, 10)} />
      </section>
    </div>
  )
}

function Results({ query, params, setParams }) {
  const sort = OPTIONS.some((o) => o.value === params.get('sort')) ? params.get('sort') : 'relevance'
  const category = params.get('cat') || ''
  const { lang, t, num, categoryName } = useI18n()
  const matches = useMemo(() => searchImages(query, lang), [query, lang])
  const counts = useMemo(() => {
    const map = new Map()
    matches.forEach((i) => map.set(i.category, (map.get(i.category) || 0) + 1))
    return map
  }, [matches])
  const images = useMemo(
    () => sortImages(category ? matches.filter((i) => i.category === category) : matches, sort),
    [matches, category, sort],
  )

  // With nothing in the library, the internet results are the only thing to show.
  const web = matches.length === 0 || params.get('src') === 'web'

  const update = (next) => {
    const merged = {
      q: query,
      cat: category,
      sort: sort === 'relevance' ? '' : sort,
      src: params.get('src') || '',
      ...next,
    }
    if (merged.sort === 'relevance') merged.sort = ''
    setParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v)), { replace: true })
  }

  const chips = CATEGORIES.filter((c) => counts.has(c.slug) || c.slug === category)

  const count = images.length
  let summary = t('count.ideas', { count })
  if (CATEGORIES.some((c) => c.slug === category)) {
    summary = t('search.countInCategory', { count, category: categoryName(category) })
  } else if (category) {
    summary = t('search.countInUnknown', { count })
  }

  return (
    <div>
      <header className="mb-5">
        <h1 className="break-words text-4xl sm:text-5xl">{t('search.resultsFor', { query })}</h1>
        {!web && (
          <p className="mt-2 text-sm text-muted" role="status">
            {summary}
          </p>
        )}
      </header>

      {matches.length > 0 && (
        <div role="group" aria-label={t('web.source')} className="mb-4 flex flex-wrap gap-2">
          <button type="button" aria-pressed={!web} className={cx('chip', !web && 'chip-active')} onClick={() => update({ src: '' })}>
            STYLEHUB ({num(matches.length)})
          </button>
          <button type="button" aria-pressed={web} className={cx('chip', web && 'chip-active')} onClick={() => update({ src: 'web' })}>
            {t('web.internet')}
          </button>
        </div>
      )}

      {!web && (
        <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label={t('search.filterByCategory')}
            className="no-scrollbar -mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1"
          >
            <button type="button" aria-pressed={!category} className={cx('chip', !category && 'chip-active')} onClick={() => update({ cat: '' })}>
              {t('search.all', { count: matches.length })}
            </button>
            {chips.map((c) => (
              <button
                key={c.slug}
                type="button"
                aria-pressed={category === c.slug}
                className={cx('chip', category === c.slug && 'chip-active')}
                onClick={() => update({ cat: c.slug })}
              >
                {categoryName(c.slug)} ({num(counts.get(c.slug) || 0)})
              </button>
            ))}
          </div>
          <SortControl options={OPTIONS} value={sort} onChange={(value) => update({ sort: value })} />
        </div>
      )}

      {web ? (
        <WebResults key={query} query={query} />
      ) : images.length > 0 ? (
        <InfiniteGallery items={images} resetKey={`${query}-${category}-${sort}`} />
      ) : (
        <div className="space-y-10">
          <EmptyState icon={SearchX} title={t('search.emptyTitle')} message={t('search.emptyCategory')}>
            <button type="button" className="btn-primary" onClick={() => update({ cat: '' })}>
              {t('search.showAllCategories')}
            </button>
          </EmptyState>
          <section>
            <SectionHeading title={t('search.browseCategories')} />
            <CategoryPills />
          </section>
        </div>
      )}
    </div>
  )
}

export default function Search() {
  const [params, setParams] = useSearchParams()
  const query = (params.get('q') || '').trim()
  const { actions } = useStore()
  const { t } = useI18n()
  useDocumentTitle(query ? t('search.documentTitle', { query }) : t('search.title'))

  // Searches opened from tags, creators or a shared link are remembered too.
  useEffect(() => {
    if (query) actions.addRecentSearch(query)
  }, [query, actions])

  return (
    <div className="page-wrap pt-6 sm:pt-8">
      {query ? <Results query={query} params={params} setParams={setParams} /> : <SearchLanding />}
    </div>
  )
}
