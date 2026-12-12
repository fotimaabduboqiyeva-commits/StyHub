import Avatar from '../ui/Avatar.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { cx } from '../../lib/format.js'

/** A user's photo (or initials) with a small green dot while they are online. */
export default function UserAvatar({ user, size = 'md', className, showOnline = true }) {
  const { t } = useI18n()
  const online = showOnline && user.online
  return (
    <span className={cx('relative inline-flex shrink-0', className)}>
      <Avatar name={user.displayName || user.username} src={user.photo || ''} size={size} />
      {online && (
        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-page bg-emerald-500">
          <span className="sr-only">{t('people.online')}</span>
        </span>
      )}
    </span>
  )
}
