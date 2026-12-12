import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import EmptyState from '../components/ui/EmptyState.jsx'
import CategoryPills from '../components/ui/CategoryPills.jsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { useI18n } from '../i18n/I18nContext.jsx'

export default function NotFound() {
  const { t } = useI18n()
  useDocumentTitle(t('notFound.documentTitle'))

  return (
    <div className="page-wrap space-y-8 pt-8">
      <EmptyState
        headingLevel={1}
        icon={Compass}
        title={t('notFound.title')}
        message={t('notFound.message')}
      >
        <Link to="/" className="btn-primary">
          {t('notFound.back')}
        </Link>
        <Link to="/explore" className="btn-outline">
          {t('common.exploreIdeas')}
        </Link>
      </EmptyState>
      <CategoryPills />
    </div>
  )
}
