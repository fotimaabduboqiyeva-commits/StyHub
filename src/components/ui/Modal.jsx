import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useDialog } from '../../hooks/useDialog.js'
import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

/** Closes only when both press and release happen on the backdrop itself. */
export function useBackdropClose(onClose) {
  const pressed = useRef(false)
  return {
    onPointerDown: (e) => {
      pressed.current = e.target === e.currentTarget
    },
    onClick: (e) => {
      if (pressed.current && e.target === e.currentTarget) onClose()
    },
  }
}

export default function Modal({ title, description, onClose, children, footer, size = 'md', role = 'dialog' }) {
  const { t } = useI18n()
  const ref = useDialog({ onClose })
  const titleId = useId()
  const descriptionId = useId()
  const backdrop = useBackdropClose(onClose)

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex animate-fade items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
      {...backdrop}
    >
      <div
        ref={ref}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cx(
          'flex max-h-[92dvh] w-full animate-pop flex-col overflow-hidden rounded-t-3xl border border-line bg-page shadow-lift outline-none sm:rounded-3xl',
          size === 'sm' && 'sm:max-w-md',
          size === 'md' && 'sm:max-w-lg',
          size === 'lg' && 'sm:max-w-3xl',
        )}
      >
        <div className="flex items-start gap-3 px-5 pb-3 pt-5 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="break-words text-3xl leading-tight">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-muted">
                {description}
              </p>
            )}
          </div>
          <button type="button" className="icon-btn -mr-2 -mt-1" aria-label={t('common.closeDialog')} onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="slim-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6">
          {children}
        </div>
        {footer && (
          <div className="pb-safe border-t border-line bg-surface">
            <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-4 sm:px-6">{footer}</div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
