import { Link } from 'react-router-dom'
import CategoryIcon from './CategoryIcon.jsx'
import { CATEGORIES } from '../../data/categories.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

export default function CategoryPills() {
  const { t, categoryName } = useI18n()

  return (
    <nav aria-label={t('category.browse')}>
      <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
        {CATEGORIES.map((c) => (
          <li key={c.slug} className="shrink-0">
            <Link to={`/category/${c.slug}`} className="chip !min-h-[2.75rem] !px-5">
              <CategoryIcon name={c.icon} size={16} className="text-accent" />
              {categoryName(c.slug)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
