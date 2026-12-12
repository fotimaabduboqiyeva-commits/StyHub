import { Check, UserPlus } from 'lucide-react'
import { useStore } from '../../context/StoreContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useRequireLogin } from '../../hooks/useRequireLogin.js'
import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'

export default function FollowButton({ author, className }) {
  const { isFollowing, actions } = useStore()
  const { toast } = useToast()
  const { t } = useI18n()
  const requireLogin = useRequireLogin()
  const following = isFollowing(author.id)
  const Icon = following ? Check : UserPlus

  return (
    <button
      type="button"
      aria-pressed={following}
      aria-label={t(following ? 'follow.unfollowName' : 'follow.followName', { name: author.name })}
      className={cx(following ? 'btn-outline' : 'btn-primary', 'shrink-0 !px-4', className)}
      onClick={() => {
        if (!requireLogin()) return
        actions.toggleFollow(author.id)
        const message = msg(following ? 'follow.unfollowed' : 'follow.followed', { name: author.name })
        toast(message, { key: `follow-${author.id}` })
      }}
    >
      <Icon size={15} aria-hidden="true" />
      {t(following ? 'follow.following' : 'follow.follow')}
    </button>
  )
}
