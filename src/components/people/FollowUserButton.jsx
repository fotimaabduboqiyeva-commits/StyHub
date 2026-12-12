import { useState } from 'react'
import { Check, Loader2, UserPlus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useRealtime } from '../../context/RealtimeContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useErrorText } from '../../hooks/useErrorText.js'
import { useRequireLogin } from '../../hooks/useRequireLogin.js'
import { api } from '../../lib/api.js'
import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'

/**
 * Follow / Unfollow for a real user. Waits for the server, then calls `onChange(patch)` with the
 * fields that changed (`isFollowing`, `followers`) so the list or page that shows the user can update.
 * Renders nothing for the signed-in user themself.
 */
export default function FollowUserButton({ user, onChange, className }) {
  const { user: me } = useAuth()
  const { refreshCounters } = useRealtime()
  const { toast } = useToast()
  const { t } = useI18n()
  const errorText = useErrorText()
  const requireLogin = useRequireLogin()
  const [busy, setBusy] = useState(false)

  if (me && me.id === user.id) return null
  const following = Boolean(user.isFollowing)
  const Icon = busy ? Loader2 : following ? Check : UserPlus
  const label = following ? t('follow.following') : t(user.followsYou ? 'follow.followBack' : 'follow.follow')

  const toggle = async () => {
    if (busy || !requireLogin()) return
    setBusy(true)
    try {
      await api(`/users/${user.id}/follow`, { method: following ? 'DELETE' : 'POST' })
      const followers = Math.max(0, (user.followers || 0) + (following ? -1 : 1))
      onChange?.({ isFollowing: !following, followers })
      refreshCounters()
      toast(msg(following ? 'follow.unfollowed' : 'follow.followed', { name: user.displayName }), {
        key: `follow-user-${user.id}`,
      })
    } catch (error) {
      toast(errorText(error), { key: `follow-user-${user.id}`, tone: 'info' })
    }
    setBusy(false)
  }

  return (
    <button
      type="button"
      aria-pressed={following}
      aria-busy={busy}
      aria-label={t(following ? 'follow.unfollowName' : 'follow.followName', { name: user.displayName })}
      disabled={busy}
      className={cx(following ? 'btn-outline' : 'btn-primary', 'shrink-0 !px-4', className)}
      onClick={toggle}
    >
      <Icon size={15} className={busy ? 'animate-spin' : undefined} aria-hidden="true" />
      {label}
    </button>
  )
}
