import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Clock, Hash, Search, TrendingUp, User, X } from 'lucide-react'
import CategoryIcon from '../ui/CategoryIcon.jsx'
import { useStore } from '../../context/StoreContext.jsx'
import { usePageLocation } from '../../context/PageLocationContext.jsx'
import { useImageLink } from '../../hooks/useImageLink.js'
import { searchPath, suggest } from '../../lib/search.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { categoryBySlug } from '../../data/categories.js'
import { TRENDING_TERMS, imageById } from '../../data/library.js'
import { thumbUrl } from '../../lib/images.js'

const queryFrom = (location) =>
  location.pathname === '/search' ? new URLSearchParams(location.search).get('q') || '' : ''

const heading = 'px-3 pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-[0.18em] text-muted'

export default function SearchBox() {
  const { recentSearches, actions } = useStore()
  const pageLocation = usePageLocation()
  const navigate = useNavigate()
  const imageLink = useImageLink()
  const { lang, t, rich } = useI18n()
  const urlQuery = queryFrom(pageLocation)
  const [value, setValue] = useState(urlQuery)
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const inputRef = useRef(null)
  const panelId = useId()
  const onSearchPage = pageLocation.pathname === '/search'
  // Set while typing updates the results page, so the panel stays open.
  const typingRef = useRef(false)

  // Mirror the query in the address bar (including back / forward). A trailing space the user is
  // still typing is kept.
  useEffect(() => {
    setValue((v) => (v.trim() === urlQuery.trim() ? v : urlQuery))
  }, [urlQuery, pageLocation.pathname])

  useEffect(() => {
    if (typingRef.current) {
      typingRef.current = false
      return
    }
    setOpen(false)
  }, [pageLocation.pathname, pageLocation.search])

  // On the search page the results follow the field as the user types.
  useEffect(() => {
    if (!onSearchPage) return undefined
    const q = value.trim()
    if (q === urlQuery.trim()) return undefined
    const id = setTimeout(() => {
      typingRef.current = true
      navigate(q ? searchPath(q) : '/search', { replace: true })
    }, 250)
    return () => clearTimeout(id)
  }, [value, onSearchPage, urlQuery, navigate])

  // "/" jumps to the search field from anywhere.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target.closest?.('input, textarea, select, [role="dialog"], [role="alertdialog"]')) return
      if (document.querySelector('[aria-modal="true"]')) return
      e.preventDefault()
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const close = () => {
    setOpen(false)
    inputRef.current?.blur()
  }

  const runSearch = (query) => {
    const q = query.trim()
    if (!q) {
      navigate('/search')
      close()
      return
    }
    actions.addRecentSearch(q)
    setValue(q)
    close()
    navigate(searchPath(q))
  }

  const pick = (suggestion) => {
    if (suggestion.type === 'category') {
      close()
      navigate(`/category/${suggestion.slug}`)
    } else if (suggestion.type === 'image') {
      close()
      const link = imageLink(suggestion.imageId)
      navigate(link.to, { replace: link.replace, state: link.state })
    } else {
      runSearch(suggestion.label)
    }
  }

  // Arrow keys move between the input and the suggestion buttons.
  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      inputRef.current?.focus()
      setOpen(false)
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    if (!open) {
      setOpen(true)
      return
    }
    const options = [...rootRef.current.querySelectorAll('[data-option]')]
    if (!options.length) return
    const current = options.indexOf(document.activeElement)
    const next = e.key === 'ArrowDown' ? current + 1 : current - 1
    if (next < 0) inputRef.current.focus()
    else options[Math.min(next, options.length - 1)].focus()
  }

  const suggestions = value.trim() ? suggest(value, lang) : []

  const icons = { tag: Hash, author: User, image: ArrowUpRight }

  return (
    <div
      ref={rootRef}
      className="relative w-full"
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          runSearch(value)
        }}
      >
        <button
          type="submit"
          className="absolute left-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-ink"
          aria-label={t('nav.search')}
        >
          <Search size={18} aria-hidden="true" />
        </button>
        <input
          ref={inputRef}
          id="global-search"
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          className="field h-12 !rounded-full !bg-cream !pl-12 !pr-11"
          placeholder={t('search.placeholder')}
          aria-label={t('search.inputLabel')}
          aria-expanded={open}
          aria-controls={panelId}
          value={value}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setValue(e.target.value)
            setOpen(true)
          }}
        />
        {value && (
          <button
            type="button"
            className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-beige hover:text-ink"
            aria-label={t('search.clearText')}
            onClick={() => {
              setValue('')
              inputRef.current?.focus()
              setOpen(true)
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </form>

      {open && (value.trim() || !onSearchPage || recentSearches.length > 0) && (
        <div
          id={panelId}
          className="slim-scrollbar absolute inset-x-0 top-full z-50 mt-2 max-h-[min(26rem,62vh)] animate-pop overflow-y-auto rounded-3xl border border-line bg-surface p-2 shadow-lift"
          // Keeps focus in the field while pressing inside the panel.
          onMouseDown={(e) => e.preventDefault()}
        >
          {value.trim() ? (
            <>
              <button type="button" data-option className="menu-item" onClick={() => runSearch(value)}>
                <Search size={16} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">
                  {rich('search.for', {
                    query: <strong key="query">{t('search.quoted', { query: value.trim() })}</strong>,
                  })}
                </span>
              </button>
              {suggestions.length === 0 && (
                <p className="px-3 py-3 text-sm text-muted">{t('search.noSuggestions')}</p>
              )}
              <ul aria-label={t('search.suggestions')}>
                {suggestions.map((s) => {
                  const Icon = icons[s.type]
                  const photo = s.type === 'image' ? imageById(s.imageId)?.photo : null
                  return (
                    <li key={`${s.type}-${s.label}-${s.imageId || ''}`}>
                      <button type="button" data-option className="menu-item" onClick={() => pick(s)}>
                        {s.type === 'category' ? (
                          <CategoryIcon name={categoryBySlug(s.slug).icon} size={16} />
                        ) : photo ? (
                          <img
                            src={thumbUrl(photo)}
                            alt=""
                            loading="lazy"
                            className="h-9 w-9 shrink-0 rounded-lg bg-beige object-cover"
                          />
                        ) : (
                          <Icon size={16} aria-hidden="true" />
                        )}
                        <span className="min-w-0 flex-1 truncate">{s.label}</span>
                        <span className="text-xs font-normal text-muted">{t(`search.kind.${s.type}`)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <>
              {recentSearches.length > 0 && (
                <section aria-label={t('search.recentTitle')}>
                  <div className="flex items-center justify-between">
                    <h2 className={`${heading} font-sans`}>{t('search.recent')}</h2>
                    <button
                      type="button"
                      data-option
                      className="rounded-full px-3 py-1 text-xs font-bold text-accent hover:bg-cream"
                      onClick={() => {
                        actions.clearRecentSearches()
                        inputRef.current?.focus()
                      }}
                    >
                      {t('common.clearAll')}
                    </button>
                  </div>
                  <ul>
                    {recentSearches.map((q) => (
                      <li key={q} className="flex items-center gap-1">
                        <button type="button" data-option className="menu-item min-w-0 flex-1" onClick={() => runSearch(q)}>
                          <Clock size={16} className="shrink-0 text-muted" aria-hidden="true" />
                          <span className="truncate">{q}</span>
                        </button>
                        <button
                          type="button"
                          className="icon-btn !h-9 !w-9 text-muted"
                          aria-label={t('search.removeRecent', { query: q })}
                          onClick={() => {
                            actions.removeRecentSearch(q)
                            inputRef.current?.focus()
                          }}
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {/* The search page already lists trending terms, so the panel doesn't repeat them. */}
              {!onSearchPage && (
              <section aria-label={t('search.trendingAria')}>
                <h2 className={`${heading} font-sans`}>{t('search.trending')}</h2>
                <ul className="flex flex-wrap gap-2 px-2 pb-2 pt-1">
                  {TRENDING_TERMS.map((term) => (
                    <li key={term}>
                      <button type="button" data-option className="chip" onClick={() => runSearch(term)}>
                        <TrendingUp size={14} aria-hidden="true" />
                        {term}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
