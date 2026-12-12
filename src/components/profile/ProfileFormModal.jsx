import { useId, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import TextField from '../ui/TextField.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useErrorText } from '../../hooks/useErrorText.js'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { msg } from '../../i18n/core.js'
import { displayNameProblem, LIMITS } from '../../lib/validation.js'

/** Edits the display name and the bio. The username is shown but cannot be changed. */
export default function ProfileFormModal({ onClose }) {
  const { user, updateProfile } = useAuth()
  const { toast } = useToast()
  const { t } = useI18n()
  const errorText = useErrorText()
  const [displayName, setDisplayName] = useState(user.displayName)
  const [bio, setBio] = useState(user.bio)
  const [nameError, setNameError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const nameRef = useRef(null)
  const formId = useId()

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setFormError('')
    const problem = displayNameProblem(displayName, true)
    setNameError(problem)
    if (problem) {
      nameRef.current?.focus()
      return
    }
    setBusy(true)
    try {
      await updateProfile({ displayName: displayName.trim(), bio: bio.trim() })
      toast(msg('profile.updated'), { key: 'profile' })
      onClose()
    } catch (error) {
      setBusy(false)
      if (error.code === 'validation' && error.fields?.displayName) {
        setNameError('account.error.validation')
        nameRef.current?.focus()
      } else {
        setFormError(errorText(error))
      }
    }
  }

  return (
    <Modal
      title={t('profile.edit')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" form={formId} className="btn-primary" disabled={busy} aria-busy={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {t('common.saveChanges')}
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
          label={t('profileForm.name')}
          inputRef={nameRef}
          value={displayName}
          count={{ value: displayName.length, max: LIMITS.displayName }}
          maxLength={LIMITS.displayName}
          error={nameError && t(nameError)}
          autoComplete="name"
          onChange={(e) => setDisplayName(e.target.value)}
        />
        <TextField
          label={t('profileForm.username')}
          value={`@${user.username}`}
          readOnly
          hint={t('profileForm.usernameFixed')}
          autoComplete="off"
          onChange={() => {}}
        />
        <TextField
          label={t('profileForm.bio')}
          multiline
          value={bio}
          count={{ value: bio.length, max: LIMITS.bio }}
          maxLength={LIMITS.bio}
          placeholder={t('profileForm.bioPlaceholder')}
          onChange={(e) => setBio(e.target.value)}
        />
      </form>
    </Modal>
  )
}
