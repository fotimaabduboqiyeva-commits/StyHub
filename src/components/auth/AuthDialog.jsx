import { useId, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import TextField from '../ui/TextField.jsx'
import GoogleButton from './GoogleButton.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useErrorText } from '../../hooks/useErrorText.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'
import {
  displayNameProblem,
  LIMITS,
  normalizeUsername,
  passwordProblem,
  usernameProblem,
} from '../../lib/validation.js'

const FIELD_ORDER = ['username', 'displayName', 'password']

/** Log in / Sign up. Validates like the server does and maps the server's answers to translated texts. */
export default function AuthDialog({ mode: initialMode = 'login', onClose }) {
  const { login, loginWithGoogle, register } = useAuth()
  const { toast } = useToast()
  const { t } = useI18n()
  const errorText = useErrorText()
  const [mode, setMode] = useState(initialMode)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  // Field problems are translation keys.
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const refs = { username: useRef(null), displayName: useRef(null), password: useRef(null) }
  const formId = useId()
  const registering = mode === 'register'

  const problems = () => {
    const found = {}
    if (registering) {
      found.username = usernameProblem(username)
      found.displayName = displayNameProblem(displayName)
      found.password = passwordProblem(password)
    } else {
      if (!normalizeUsername(username)) found.username = 'auth.username.required'
      // People often type their e-mail address here: say what the field wants.
      else if (username.includes('@')) found.username = 'auth.username.email'
      if (!password) found.password = 'auth.password.required'
    }
    return Object.fromEntries(Object.entries(found).filter(([, value]) => value))
  }

  const show = (map) => {
    setErrors(map)
    const first = FIELD_ORDER.find((name) => map[name])
    if (first) refs[first].current?.focus()
  }

  const switchMode = (next) => {
    setMode(next)
    setErrors({})
    setFormError('')
    setPassword('')
    window.setTimeout(() => refs.username.current?.focus(), 0)
  }

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setFormError('')
    const found = problems()
    if (Object.keys(found).length) {
      show(found)
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const name = normalizeUsername(username)
      const user = registering
        ? await register({ username: name, password, displayName: displayName.trim() || undefined })
        : await login(name, password)
      toast(msg(registering ? 'auth.welcomeNew' : 'auth.welcomeBack', { name: user.displayName }), { key: 'auth' })
      onClose()
    } catch (error) {
      setBusy(false)
      if (error.code === 'username_taken') {
        show({ username: 'auth.username.taken' })
      } else if (error.code === 'validation' && error.fields) {
        // The server's wording is English: show our own text for each field it names.
        const own = {
          username: usernameProblem(username),
          displayName: displayNameProblem(displayName),
          password: passwordProblem(password),
        }
        const mapped = {}
        for (const name of Object.keys(error.fields)) {
          if (FIELD_ORDER.includes(name)) mapped[name] = own[name] || 'account.error.validation'
        }
        if (Object.keys(mapped).length) show(mapped)
        else setFormError(errorText(error))
      } else {
        setFormError(errorText(error))
        if (error.code === 'invalid_credentials') refs.password.current?.focus()
      }
    }
  }

  const google = async (credential) => {
    if (busy) return
    setFormError('')
    setBusy(true)
    try {
      const { user, created } = await loginWithGoogle(credential)
      toast(msg(created ? 'auth.welcomeNew' : 'auth.welcomeBack', { name: user.displayName }), { key: 'auth' })
      onClose()
    } catch (error) {
      setBusy(false)
      setFormError(errorText(error))
    }
  }

  const fieldError = (name) => (errors[name] ? t(errors[name]) : '')
  // Typing in a field clears its old error, so a message never outlives the text it was about.
  const edit = (name, setter) => (e) => {
    setter(e.target.value)
    setErrors((old) => (old[name] ? { ...old, [name]: undefined } : old))
  }

  return (
    <Modal
      title={t(registering ? 'auth.registerTitle' : 'auth.loginTitle')}
      description={t(registering ? 'auth.registerIntro' : 'auth.loginIntro')}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" form={formId} className="btn-primary min-w-[7.5rem]" disabled={busy} aria-busy={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {t(registering ? 'auth.register' : 'auth.login')}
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
        <TextField
          label={t('auth.username')}
          inputRef={refs.username}
          data-autofocus
          value={username}
          error={fieldError('username')}
          hint={registering ? t('auth.username.hint') : undefined}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={LIMITS.usernameMax + 8}
          onChange={edit('username', setUsername)}
        />
        {registering && (
          <TextField
            label={t('auth.displayName')}
            inputRef={refs.displayName}
            value={displayName}
            error={fieldError('displayName')}
            hint={t('auth.displayName.hint')}
            autoComplete="name"
            maxLength={LIMITS.displayName + 10}
            onChange={edit('displayName', setDisplayName)}
          />
        )}
        <TextField
          label={t('auth.password')}
          inputRef={refs.password}
          password
          value={password}
          error={fieldError('password')}
          hint={registering ? t('auth.password.hint') : undefined}
          autoComplete={registering ? 'new-password' : 'current-password'}
          maxLength={LIMITS.passwordMax + 20}
          onChange={edit('password', setPassword)}
        />
        <GoogleButton register={registering} onCredential={google} />
        <p className="text-center text-sm text-muted">
          {t(registering ? 'auth.haveAccount' : 'auth.noAccount')}{' '}
          <button
            type="button"
            className="rounded font-bold text-accent underline-offset-2 hover:underline"
            onClick={() => switchMode(registering ? 'login' : 'register')}
          >
            {t(registering ? 'auth.login' : 'auth.register')}
          </button>
        </p>
      </form>
    </Modal>
  )
}
