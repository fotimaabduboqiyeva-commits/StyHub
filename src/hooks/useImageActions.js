import { useCallback } from 'react'
import { useStoreActions } from '../context/StoreContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { useRequireLogin } from './useRequireLogin.js'
import { originalUrl } from '../lib/images.js'
import { msg } from '../i18n/core.js'

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback for insecure origins or browsers without the async clipboard API.
    const previous = document.activeElement
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    ;(previous?.parentElement || document.body).appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    previous?.focus?.({ preventScroll: true })
    return ok
  }
}

export function useImageActions() {
  const actions = useStoreActions()
  const { toast } = useToast()

  const requireLogin = useRequireLogin()

  const toggleLike = useCallback(
    (image) => requireLogin() && actions.toggleLike(image.id),
    [actions, requireLogin],
  )

  const toggleSave = useCallback(
    (image) => {
      if (!requireLogin()) return
      if (!actions.getState().saved.includes(image.id)) {
        actions.save(image.id)
        toast(msg('toast.saved', { title: image.title }), { key: `save-${image.id}` })
        return
      }
      const snapshot = actions.unsave(image.id)
      const boards = snapshot.memberships.length
      toast(boards ? msg('toast.removedSavedBoards', { count: boards }) : msg('toast.removedSaved'), {
        key: `save-${image.id}`,
        action: { label: msg('common.undo'), onClick: () => actions.restoreSaved(snapshot) },
      })
    },
    [actions, toast, requireLogin],
  )

  const removeFromBoard = useCallback(
    (board, image) => {
      const index = board.imageIds.indexOf(image.id)
      actions.removeFromBoard(board.id, image.id)
      toast(msg('toast.removedFromBoard', { board: board.name }), {
        key: `board-${board.id}-${image.id}`,
        action: { label: msg('common.undo'), onClick: () => actions.addToBoard(board.id, image.id, index) },
      })
    },
    [actions, toast],
  )

  const share = useCallback(
    async (image) => {
      const url = `${window.location.origin}${window.location.pathname}#/image/${image.id}`
      const ok = await copyText(url)
      toast(ok ? msg('toast.linkCopied') : msg('toast.copyThisLink', { url }), { key: 'share', tone: ok ? 'ok' : 'info' })
    },
    [toast],
  )

  const download = useCallback(
    async (image) => {
      toast(msg('toast.preparingDownload'), { key: 'download', tone: 'info' })
      try {
        const response = await fetch(originalUrl(image.photo))
        if (!response.ok) throw new Error(String(response.status))
        const href = URL.createObjectURL(await response.blob())
        const link = document.createElement('a')
        link.href = href
        link.download = `stylehub-${image.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${image.id}.jpg`
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(href), 10_000)
        toast(msg('toast.downloadStarted'), { key: 'download' })
      } catch {
        toast(msg('toast.downloadFailed'), { key: 'download', tone: 'info' })
      }
    },
    [toast],
  )

  return { toggleLike, toggleSave, removeFromBoard, share, download }
}
