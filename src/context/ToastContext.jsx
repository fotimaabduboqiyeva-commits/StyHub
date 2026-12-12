import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Info, X } from 'lucide-react'
import { useI18n } from '../i18n/I18nContext.jsx'

const ToastContext = createContext(null)

function Toast({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false)
  const { t, tx } = useI18n()

  useEffect(() => {
    if (paused) return undefined
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.action ? 7000 : 3500)
    return () => window.clearTimeout(timer)
  }, [paused, toast, onDismiss])

  const Icon = toast.tone === 'info' ? Info : Check

  return (
    <div
      className="pointer-events-auto flex w-full max-w-md animate-pop items-center gap-3 rounded-2xl bg-ink py-2 pl-4 pr-2 text-sm text-page shadow-lift"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon size={17} className="shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 py-1.5 font-medium">{tx(toast.message)}</p>
      {toast.action && (
        <button
          type="button"
          className="shrink-0 rounded-full bg-page/15 px-4 py-2 font-bold hover:bg-page/25"
          onClick={() => {
            toast.action.onClick()
            onDismiss(toast.id)
          }}
        >
          {tx(toast.action.label)}
        </button>
      )}
      <button
        type="button"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-page/15"
        aria-label={t('toast.dismiss')}
        onClick={() => onDismiss(toast.id)}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  )
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const counter = useRef(0)

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const push = useCallback((message, options = {}) => {
    counter.current += 1
    const toast = { id: counter.current, message, ...options }
    // A toast with the same key replaces the previous one instead of stacking.
    setToasts((list) => [...list.filter((t) => !options.key || t.key !== options.key), toast].slice(-3))
  }, [])

  const clear = useCallback(() => setToasts([]), [])

  const value = useMemo(() => ({ toast: push, clearToasts: clear }), [push, clear])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-[90] flex flex-col items-center gap-2 px-4 md:bottom-6"
        >
          {toasts.map((t) => (
            <Toast key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
