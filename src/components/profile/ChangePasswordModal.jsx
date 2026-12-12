import { useId, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import TextField from '../ui/TextField.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useErrorText } from '../../hooks/useErrorText.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'
import { LIMITS, passwordProblem } from '../../lib/validation.js'

/** Changes the password. The server keeps this session and ends the others. */
export default function ChangePasswordModal({ onClose }) {
  const { user, changePassword } = useAuth()
  const hasPassword = user?.hasPassword !== false
  const { toast } = useToast()
  const { t } = useI18n()
  const errorText = useErrorText()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const refs = { current: useRef(null), next: useRef(null), repeat: useRef(null) }
  const formId = useId()

  const show = (map) => {
    setErrors(map)
    const first = ['current', 'next', 'repeat'].find((name) => map[name])
    if (first) refs[first].current?.focus()
  }

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setFormError('')
    const found = {}
    if (hasPassword && !current) found.current = 'auth.password.required'
    const nextProblem = passwordProblem(next)
    if (nextProblem) found.next = nextProblem
    else if (hasPassword && next === current) found.next = 'account.password.same'
    if (!found.next && repeat !== next) found.repeat = 'account.password.mismatch'
    if (Object.keys(found).length) {
      show(found)
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await changePassword(hasPassword ? current : null, next)
      toast(msg(hasPassword ? 'account.password.changed' : 'account.password.set'), { key: 'password' })
      onClose()
    } catch (error) {
      setBusy(false)
      if (error.code === 'invalid_credentials') show({ current: 'account.password.wrong' })
      else if (error.code === 'validation') show({ next: passwordProblem(next) || 'account.error.validation' })
      else setFormError(errorText(error))
    }
  }

  const fieldError = (name) => (errors[name] ? t(errors[name]) : '')

  return (
    <Modal
      title={t(hasPassword ? 'account.password.title' : 'account.password.setTitle')}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" form={formId} className="btn-primary" disabled={busy} aria-busy={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {t(hasPassword ? 'account.password.submit' : 'account.password.setTitle')}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
            {formError}
          </p>
        )}
        {hasPassword && (
          <TextField
            label={t('account.password.current')}
            inputRef={refs.current}
            data-autofocus
            password
            value={current}
            error={fieldError('current')}
            autoComplete="current-password"
            maxLength={LIMITS.passwordMax + 20}
            onChange={(e) => setCurrent(e.target.value)}
          />
        )}
        <TextField
          label={t('account.password.new')}
          inputRef={refs.next}
          data-autofocus={hasPassword ? undefined : true}
          password
          value={next}
          error={fieldError('next')}
          hint={t('auth.password.hint')}
          autoComplete="new-password"
          maxLength={LIMITS.passwordMax + 20}
          onChange={(e) => setNext(e.target.value)}
        />
        <TextField
          label={t('account.password.repeat')}
          inputRef={refs.repeat}
          password
          value={repeat}
          error={fieldError('repeat')}
          autoComplete="new-password"
          maxLength={LIMITS.passwordMax + 20}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </form>
    </Modal>
  )
}
