import { useId, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import TextField from '../ui/TextField.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useErrorText } from '../../hooks/useErrorText.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'
import { LIMITS } from '../../lib/validation.js'

/** Asks for the password and says plainly what disappears. */
export default function DeleteAccountModal({ onClose }) {
  const { user, deleteAccount } = useAuth()
  const hasPassword = user?.hasPassword !== false
  const { toast } = useToast()
  const { t } = useI18n()
  const errorText = useErrorText()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const passwordRef = useRef(null)
  const formId = useId()

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setFormError('')
    if (!password.trim()) {
      setError(hasPassword ? 'auth.password.required' : 'account.delete.usernameRequired')
      passwordRef.current?.focus()
      return
    }
    setError('')
    setBusy(true)
    try {
      await deleteAccount(hasPassword ? password : password.trim().toLowerCase())
      onClose()
      toast(msg('account.delete.done'), { key: 'account', tone: 'info' })
    } catch (failure) {
      setBusy(false)
      if (failure.code === 'invalid_credentials' || (!hasPassword && failure.code === 'validation')) {
        setError(hasPassword ? 'account.password.wrong' : 'account.delete.usernameWrong')
        passwordRef.current?.focus()
      } else {
        setFormError(errorText(failure))
      }
    }
  }

  return (
    <Modal
      title={t('account.delete.title')}
      size="sm"
      role="alertdialog"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" form={formId} className="btn-danger" disabled={busy} aria-busy={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {t('account.delete.confirm')}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm leading-relaxed text-muted">{t('account.delete.message')}</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>{t('account.delete.item.profile')}</li>
          <li>{t('account.delete.item.data')}</li>
          <li>{t('account.delete.item.social')}</li>
          <li>{t('account.delete.item.messages')}</li>
        </ul>
        {formError && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
            {formError}
          </p>
        )}
        <TextField
          label={t(hasPassword ? 'account.delete.password' : 'account.delete.username', { username: user.username })}
          inputRef={passwordRef}
          data-autofocus
          password={hasPassword}
          value={password}
          error={error && t(error)}
          autoComplete={hasPassword ? 'current-password' : 'off'}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={LIMITS.passwordMax + 20}
          onChange={(e) => setPassword(e.target.value)}
        />
      </form>
    </Modal>
  )
}
