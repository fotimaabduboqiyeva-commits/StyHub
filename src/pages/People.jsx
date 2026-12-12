import { useState } from 'react'
import { Search, UserRound, Users } from 'lucide-react'
import UserGrid from '../components/people/UserGrid.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useUI } from '../context/UIContext.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useDebounced, usePagedList } from '../hooks/usePagedList.js'
import { useI18n } from '../i18n/I18nContext.jsx'

export default function People() {
  const { user, loading } = useAuth()
  const { openAuth } = useUI()
  const { t } = useI18n()
  useDocumentTitle(t('people.title'))

  if (!user) {
    return (
      <div className="page-wrap pt-6 sm:pt-8">
        <EmptyState
          icon={UserRound}
          headingLevel={1}
          title={t('people.guestTitle')}
          message={t('people.guestMessage')}
        >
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
  return <PeopleSearch />
}

function PeopleSearch() {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const q = useDebounced(query.trim(), 300)
  const list = usePagedList((offset, limit) => `/users?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`)

  return (
    <div className="page-wrap pt-6 sm:pt-8">
      <header className="mb-6">
        <h1 className="text-4xl sm:text-5xl">{t('people.title')}</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">{t('people.intro')}</p>
        <form role="search" className="relative mt-5 max-w-xl" onSubmit={(e) => e.preventDefault()}>
          <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            className="field !rounded-full !pl-11"
            value={query}
            maxLength={60}
            placeholder={t('people.searchPlaceholder')}
            aria-label={t('people.searchLabel')}
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        <p role="status" className="mt-3 min-h-[1.25rem] text-sm text-muted">
          {!list.loading && !list.error && t('people.found', { count: list.total })}
        </p>
      </header>
      <UserGrid
        list={list}
        empty={{
          icon: Users,
          title: t(q ? 'people.noMatchTitle' : 'people.emptyTitle'),
          message: t(q ? 'people.noMatchMessage' : 'people.emptyMessage'),
        }}
      />
    </div>
  )
}
