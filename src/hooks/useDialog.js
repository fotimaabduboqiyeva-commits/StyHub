import { useEffect, useRef } from 'react'
import { isTopDialog, popDialog, pushDialog } from '../lib/dialogStack.js'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const visible = (el) => el.offsetParent !== null || el.getClientRects().length > 0

/**
 * Modal behaviour: focus trap, Escape to close, body scroll lock and focus restore.
 * `onKeyDown` receives other key presses while this dialog is the top-most one.
 */
export function useDialog({ onClose, onKeyDown }) {
  const ref = useRef(null)
  const handlers = useRef({ onClose, onKeyDown })
  handlers.current = { onClose, onKeyDown }
  // Captured during render, before any autofocus inside the dialog moves it.
  const opener = useRef(typeof document === 'undefined' ? null : document.activeElement)

  useEffect(() => {
    const node = ref.current
    const token = {}
    pushDialog(token)
    const previous = opener.current

    if (node && !node.contains(document.activeElement)) {
      const initial = node.querySelector('[data-autofocus]') || node
      initial.focus({ preventScroll: true })
    }

    const handle = (event) => {
      if (!isTopDialog(token) || !node) return
      if (event.key === 'Escape') {
        event.preventDefault()
        handlers.current.onClose()
        return
      }
      if (event.key === 'Tab') {
        const items = [...node.querySelectorAll(FOCUSABLE)].filter(visible)
        if (!items.length) {
          event.preventDefault()
          return
        }
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        const outside = !node.contains(active) || active === node
        if (event.shiftKey && (outside || active === first)) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && (!node.contains(active) || active === last)) {
          event.preventDefault()
          first.focus()
        }
        return
      }
      handlers.current.onKeyDown?.(event)
    }

    document.addEventListener('keydown', handle)
    return () => {
      document.removeEventListener('keydown', handle)
      popDialog(token)
      if (previous && previous !== document.body && document.contains(previous)) {
        previous.focus({ preventScroll: true })
      }
    }
  }, [])

  return ref
}
