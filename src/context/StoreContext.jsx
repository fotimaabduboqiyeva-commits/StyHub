import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useAuth } from './AuthContext.jsx'
import { api, isAbort } from '../lib/api.js'
import {
  cacheKey,
  legacyHandled,
  markLegacyHandled,
  readCache,
  readLegacy,
  registerFlusher,
  StateSync,
  writeCache,
} from '../lib/accountState.js'
import * as S from '../lib/state.js'

const StoreContext = createContext(null)
// Never changes: actions plus a subscription, so a component can read only the slice it needs.
const StoreApiContext = createContext(null)

// The local cache is written at most this often; pagehide and logout write it at once.
const PERSIST_MS = 300

const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

// The three boards the pre-account demo started with.
const DEMO_BOARD_IDS = ['board-calm-interiors', 'board-weekend-wanderlust', 'board-soft-style']

/** Data of the pre-account app, but only when the person really collected something. */
function legacyState() {
  const raw = readLegacy()
  if (!raw) return null
  const state = S.sanitizeState(raw)
  if (!S.hasContent(state)) return null
  const boardImages = new Set(state.boards.flatMap((b) => b.imageIds))
  const untouchedDemo =
    state.liked.length === 0 &&
    Object.keys(state.comments).length === 0 &&
    state.boards.length === DEMO_BOARD_IDS.length &&
    state.boards.every((b) => DEMO_BOARD_IDS.includes(b.id)) &&
    state.saved.length === boardImages.size
  return untouchedDemo ? null : state
}

/**
 * The data of the signed-in account: likes, saved pictures, boards, comments, followed demo creators
 * and recent searches. Guests have the empty state. It is cached per account in localStorage and
 * synchronised with the server (GET/PUT /api/me/state).
 */
export function StoreProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [state, setState] = useState(S.createEmptyState)
  // The ref is updated synchronously so consecutive actions never read stale data.
  const ref = useRef(state)
  const session = useRef({ userId: null, sync: null })
  const listeners = useRef(new Set())
  const pending = useRef({ id: null, timer: 0 })

  const show = useCallback((next) => {
    ref.current = next
    setState(next)
    listeners.current.forEach((listener) => listener())
  }, [])

  /** Writes the waiting cache update now (debounced writes would otherwise run later). */
  const persistNow = useCallback(() => {
    const p = pending.current
    window.clearTimeout(p.timer)
    if (!p.id) return
    writeCache(p.id, S.serialize(ref.current), true)
    p.id = null
  }, [])

  /** Changes coming from the user: cached at once and uploaded soon. */
  const apply = useCallback(
    (transition, ...args) => {
      const next = transition(ref.current, ...args)
      if (next === ref.current) return
      show(next)
      const { userId: id, sync } = session.current
      if (!id || !sync) return
      pending.current.id = id
      window.clearTimeout(pending.current.timer)
      pending.current.timer = window.setTimeout(persistNow, PERSIST_MS)
      sync.markDirty()
    },
    [show, persistNow],
  )

  // Load the account's data whenever the signed-in user changes.
  useEffect(() => {
    session.current.sync?.dispose()
    session.current = { userId, sync: null }
    if (!userId) {
      show(S.createEmptyState())
      return undefined
    }

    const cached = readCache(userId)
    show(cached ? S.sanitizeState(cached.state) : S.createEmptyState())
    const sync = new StateSync({
      getSerialized: () => S.serialize(ref.current),
      onSaved: (serialized) => writeCache(userId, serialized, false),
    })
    sync.dirty = cached?.dirty ?? false
    session.current.sync = sync

    const controller = new AbortController()
    let retry = 0
    let timer = 0
    const load = async () => {
      try {
        const { state: remote } = await api('/me/state', { signal: controller.signal })
        if (!sync.dirty) {
          if (remote) {
            // The server's copy replaces the cache.
            const next = S.sanitizeState(remote)
            show(next)
            writeCache(userId, S.serialize(next), false)
          } else if (!cached && !legacyHandled()) {
            const imported = legacyState()
            if (imported) {
              show(imported)
              writeCache(userId, S.serialize(imported), true)
              sync.dirty = true
              sync.version += 1
            }
          } else if (cached && S.hasContent(S.sanitizeState(cached.state))) {
            // The server lost or never had what this browser still has.
            sync.dirty = true
            sync.version += 1
          }
        }
        // The first account that signs in on this browser decides about the old data, once.
        markLegacyHandled()
        sync.setReady()
      } catch (error) {
        if (isAbort(error) || error.status === 401) return
        retry += 1
        timer = window.setTimeout(load, Math.min(30_000, 2000 * 2 ** (retry - 1)))
      }
    }
    load()

    const unregister = registerFlusher(async () => {
      persistNow()
      if (sync.ready) await sync.flush()
    })
    return () => {
      // Still this account's state: the next effect run replaces it.
      persistNow()
      controller.abort()
      window.clearTimeout(timer)
      unregister()
      sync.dispose()
    }
  }, [userId, show, persistNow])

  // Cache and upload what is waiting when the page is hidden or closed.
  useEffect(() => {
    const flush = () => {
      persistNow()
      session.current.sync?.flush(true)
    }
    const onVisibility = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [persistNow])

  // Keep several open tabs of the same account in step.
  useEffect(() => {
    if (!userId) return undefined
    const key = cacheKey(userId)
    const onStorage = (event) => {
      if (event.key !== key || !event.newValue) return
      try {
        const next = S.sanitizeState(JSON.parse(event.newValue).state)
        if (S.serialize(next) !== S.serialize(ref.current)) show(next)
      } catch {
        // Ignore unreadable data written by something else.
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [userId, show])

  const actions = useMemo(
    () => ({
      getState: () => ref.current,
      toggleLike: (imageId) => apply(S.toggleLike, imageId),
      toggleFollow: (authorId) => apply(S.toggleFollow, authorId),
      save: (imageId) => apply(S.save, imageId),
      /** Returns a snapshot that can be passed to `restoreSaved`. */
      unsave: (imageId) => {
        const snapshot = S.snapshotSaved(ref.current, imageId)
        apply(S.unsave, imageId)
        return snapshot
      },
      restoreSaved: (snapshot) => apply(S.restoreSaved, snapshot),
      addToBoard: (boardId, imageId, index) => apply(S.addToBoard, boardId, imageId, index),
      removeFromBoard: (boardId, imageId) => apply(S.removeFromBoard, boardId, imageId),
      createBoard: (fields) => {
        const id = newId('board')
        apply(S.createBoard, id, fields)
        return id
      },
      editBoard: (boardId, fields) => apply(S.editBoard, boardId, fields),
      deleteBoard: (boardId) => apply(S.deleteBoard, boardId),
      addComment: (imageId, body) => apply(S.addComment, imageId, newId('comment'), body),
      deleteComment: (imageId, commentId) => apply(S.deleteComment, imageId, commentId),
      addRecentSearch: (q) => apply(S.addRecentSearch, q),
      removeRecentSearch: (q) => apply(S.removeRecentSearch, q),
      clearRecentSearches: () => apply(S.clearRecentSearches),
    }),
    [apply],
  )

  const value = useMemo(() => {
    const likedSet = new Set(state.liked)
    const savedSet = new Set(state.saved)
    return {
      ...state,
      isLiked: (id) => likedSet.has(id),
      isSaved: (id) => savedSet.has(id),
      isFollowing: (id) => state.following.includes(id),
      actions,
    }
  }, [state, actions])

  const storeApi = useMemo(
    () => ({
      actions,
      getState: () => ref.current,
      subscribe: (listener) => {
        listeners.current.add(listener)
        return () => listeners.current.delete(listener)
      },
    }),
    [actions],
  )

  return (
    <StoreApiContext.Provider value={storeApi}>
      <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
    </StoreApiContext.Provider>
  )
}

/** The store actions alone: a stable object, so using it does not re-render on every change. */
export function useStoreActions() {
  const value = useContext(StoreApiContext)
  if (!value) throw new Error('useStoreActions must be used inside StoreProvider')
  return value.actions
}

// One Set per id list, built once per change instead of once per card.
const idSets = new WeakMap()
function contains(list, id) {
  let set = idSets.get(list)
  if (!set) {
    set = new Set(list)
    idSets.set(list, set)
  }
  return set.has(id)
}

/** Whether one picture is liked / saved; re-renders only when these two answers change. */
export function useImageFlags(imageId) {
  const store = useContext(StoreApiContext)
  if (!store) throw new Error('useImageFlags must be used inside StoreProvider')
  const liked = useSyncExternalStore(store.subscribe, () => contains(store.getState().liked, imageId))
  const saved = useSyncExternalStore(store.subscribe, () => contains(store.getState().saved, imageId))
  return { liked, saved }
}

export function useStore() {
  const value = useContext(StoreContext)
  if (!value) throw new Error('useStore must be used inside StoreProvider')
  return value
}
