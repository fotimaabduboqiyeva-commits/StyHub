import { useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useI18n } from '../../i18n/I18nContext.jsx'

/**
 * A labelled input (or textarea) with an error line, an optional hint and character counter.
 * `password` adds a show/hide button. All other props go to the control.
 */
export default function TextField({ label, error, hint, count, multiline, password, inputRef, ...props }) {
  const { t } = useI18n()
  const id = useId()
  const [shown, setShown] = useState(false)
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const Control = multiline ? 'textarea' : 'input'
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className="min-w-0">
      <span className="mb-1.5 flex justify-between gap-2 text-sm font-semibold">
        <label htmlFor={id}>{label}</label>
        {count && (
          <span aria-hidden="true" className="shrink-0 font-normal text-muted">
            {count.value}/{count.max}
          </span>
        )}
      </span>
      <div className="relative">
        <Control
          id={id}
          ref={inputRef}
          className={multiline ? 'field min-h-[6rem] resize-y' : password ? 'field !pr-12' : 'field'}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          {...props}
          type={password ? (shown ? 'text' : 'password') : props.type}
        />
        {password && (
          <button
            type="button"
            className="icon-btn absolute right-1 top-1/2 !h-9 !w-9 -translate-y-1/2 text-muted"
            aria-pressed={shown}
            aria-label={t(shown ? 'auth.hidePassword' : 'auth.showPassword')}
            onClick={() => setShown((v) => !v)}
          >
            {shown ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
          </button>
        )}
      </div>
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
