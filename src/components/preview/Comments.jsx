import { useState } from 'react'
import { MessageCircle, Send, Trash2 } from 'lucide-react'
import Avatar from '../ui/Avatar.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useStore } from '../../context/StoreContext.jsx'
import { useUI } from '../../context/UIContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useRequireLogin } from '../../hooks/useRequireLogin.js'
import { authorById } from '../../data/authors.js'
import { seedCommentsFor } from '../../data/comments.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'
import { LIMITS } from '../../lib/state.js'

const HOUR = 3_600_000

export default function Comments({ image }) {
  const { comments, actions } = useStore()
  const { user } = useAuth()
  const { openConfirm, openAuth } = useUI()
  const { toast } = useToast()
  const { t, timeAgo } = useI18n()
  const requireLogin = useRequireLogin()
  const [text, setText] = useState('')
  // Own comments follow the current profile, so a new name or photo shows on earlier ones too.
  const you = { name: user?.displayName, photo: user?.photo || '' }

  const thread = [
    ...seedCommentsFor(image)
      .map((c) => ({ ...c, author: authorById(c.authorId), createdAt: Date.now() - c.hoursAgo * HOUR }))
      .sort((a, b) => a.createdAt - b.createdAt),
    ...(comments[image.id] || []).map((c) => ({ ...c, own: true, author: you })),
  ]

  const submit = (event) => {
    event.preventDefault()
    // The typed text stays in the field while the profile is being created.
    if (!text.trim() || !requireLogin()) return
    actions.addComment(image.id, text)
    setText('')
    toast(msg('comments.added'), { key: 'comment' })
  }

  return (
    <section aria-label={t('comments.title')} className="border-t border-line pt-5">
      <h3 className="flex items-center gap-2 text-2xl">
        <MessageCircle size={18} aria-hidden="true" />
        {thread.length ? t('count.comments', { count: thread.length }) : t('comments.title')}
      </h3>

      {thread.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-cream px-4 py-3 text-sm text-muted">
          {t('comments.empty')}
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {thread.map((comment) => (
            <li key={comment.id} className="flex gap-3">
              <Avatar name={comment.author.name} src={comment.author.photo} colors={comment.author.colors} />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">
                  <span className="font-bold text-ink">{comment.author.name}</span> · {timeAgo(comment.createdAt)}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed">{comment.text}</p>
              </div>
              {comment.own && (
                <button
                  type="button"
                  className="icon-btn !h-8 !w-8 text-muted hover:!text-danger"
                  aria-label={t('comments.delete')}
                  onClick={() =>
                    openConfirm({
                      title: msg('comments.deleteTitle'),
                      message: msg('comments.deleteMessage'),
                      confirmLabel: msg('common.delete'),
                      onConfirm: () => {
                        actions.deleteComment(image.id, comment.id)
                        toast(msg('comments.deleted'), { key: 'comment' })
                      },
                    })
                  }
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!user ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-line bg-cream/60 px-4 py-3">
          <Avatar />
          <p className="min-w-0 flex-1 text-sm text-muted">{t('comments.loginPrompt')}</p>
          <button type="button" className="btn-primary" onClick={() => openAuth('login')}>
            {t('auth.login')}
          </button>
          <button type="button" className="rounded text-sm font-bold text-accent hover:underline" onClick={() => openAuth('register')}>
            {t('auth.register')}
          </button>
        </div>
      ) : (
      <form onSubmit={submit} className="mt-4 flex items-center gap-2">
        <Avatar name={you.name} src={you.photo} />
        <input
          className="field min-w-0 flex-1 !rounded-full !py-2.5"
          value={text}
          maxLength={LIMITS.comment}
          placeholder={t('comments.add')}
          aria-label={t('comments.add')}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn-primary !w-10 shrink-0 !px-0" aria-label={t('comments.post')} disabled={!text.trim()}>
          <Send size={16} aria-hidden="true" />
        </button>
      </form>
      )}
    </section>
  )
}
