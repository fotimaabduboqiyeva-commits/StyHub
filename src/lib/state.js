// Pure state transitions for the data that belongs to an account.
//
// Consistency rules:
//   1. Every image on a board is also in `saved`.
//   2. Adding an image to a board saves it.
//   3. Removing an image from a board keeps it saved.
//   4. Un-saving an image removes it from every board (reversible via Undo).
//   5. Deleting a board keeps its images saved.
//   6. Guests have the empty state; the UI asks them to log in before anything can be added.
import { imageById } from '../data/library.js'
import { registerWebImage } from '../data/webImages.js'
import { authorById } from '../data/authors.js'

export const STATE_VERSION = 1
export const LIMITS = { boardName: 60, boardDescription: 200, displayName: 40, bio: 160, comment: 400 }

/** Nothing saved: what guests see and what a new account starts with. */
export function createEmptyState() {
  return {
    version: STATE_VERSION,
    liked: [],
    saved: [],
    boards: [],
    following: [],
    comments: {},
    recentSearches: [],
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : null)
const imageIds = (v) => strings(v)?.filter((id) => imageById(id)) ?? null
const text = (v, max, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback)
const time = (v, fallback) => (Number.isFinite(v) ? v : fallback)
function sanitizeBoards(value) {
  if (!Array.isArray(value)) return null
  const seen = new Set()
  return value.flatMap((b) => {
    if (!isObject(b) || typeof b.id !== 'string' || seen.has(b.id)) return []
    const name = text(b.name, LIMITS.boardName).trim()
    if (!name) return []
    seen.add(b.id)
    return [
      {
        id: b.id,
        name,
        description: text(b.description, LIMITS.boardDescription),
        private: Boolean(b.private),
        imageIds: imageIds(b.imageIds) ?? [],
        createdAt: time(b.createdAt, Date.now()),
        updatedAt: time(b.updatedAt, Date.now()),
      },
    ]
  })
}

function sanitizeComments(value) {
  if (!isObject(value)) return {}
  const out = {}
  for (const [imageId, list] of Object.entries(value)) {
    if (!imageById(imageId) || !Array.isArray(list)) continue
    const clean = list
      .filter((c) => isObject(c) && typeof c.id === 'string' && typeof c.text === 'string' && c.text.trim())
      .map((c) => ({ id: c.id, text: c.text.slice(0, LIMITS.comment), createdAt: time(c.createdAt, Date.now()) }))
    if (clean.length) out[imageId] = clean
  }
  return out
}

/** The state as stored: with the details of every internet picture the user still refers to. */
export function serialize(state) {
  const ids = [
    ...state.liked,
    ...state.saved,
    ...state.boards.flatMap((b) => b.imageIds),
    ...Object.keys(state.comments),
  ]
  const webImages = {}
  for (const id of ids) {
    const image = imageById(id)
    if (image?.web) webImages[id] = image.snapshot
  }
  return JSON.stringify({ ...state, webImages })
}

/** Accepts anything read from storage and always returns a valid state. */
export function sanitizeState(raw) {
  if (!isObject(raw) || raw.version !== STATE_VERSION) return createEmptyState()

  // Registered first, so the lists below recognise these ids.
  if (isObject(raw.webImages)) Object.values(raw.webImages).forEach(registerWebImage)

  const boards = sanitizeBoards(raw.boards) ?? []
  const saved = imageIds(raw.saved) ?? []
  const savedSet = new Set(saved)
  boards.forEach((board) =>
    board.imageIds.forEach((id) => {
      if (!savedSet.has(id)) {
        savedSet.add(id)
        saved.push(id)
      }
    }),
  )

  return {
    version: STATE_VERSION,
    liked: imageIds(raw.liked) ?? [],
    saved,
    boards,
    // The demo creators this account follows.
    following: strings(raw.following)?.filter((id) => authorById(id)) ?? [],
    comments: sanitizeComments(raw.comments),
    recentSearches: (strings(raw.recentSearches) ?? []).slice(0, 8),
  }
}

/** True when there is something worth keeping in data written by the pre-account version. */
export const hasContent = (state) => state.saved.length + state.liked.length + state.boards.length > 0

const toggle = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [id, ...list])

const insertAt = (list, id, index) => {
  if (list.includes(id)) return list
  const next = [...list]
  next.splice(Math.min(Math.max(index, 0), next.length), 0, id)
  return next
}

const updateBoard = (state, boardId, change) => ({
  ...state,
  boards: state.boards.map((b) => (b.id === boardId ? { ...b, ...change(b), updatedAt: Date.now() } : b)),
})

export const toggleLike = (state, imageId) => ({ ...state, liked: toggle(state.liked, imageId) })
export const toggleFollow = (state, authorId) => ({ ...state, following: toggle(state.following, authorId) })

export const save = (state, imageId) =>
  state.saved.includes(imageId) ? state : { ...state, saved: [imageId, ...state.saved] }

/** Remembers where the image lived so `restoreSaved` can put it back exactly. */
export function snapshotSaved(state, imageId) {
  return {
    imageId,
    savedIndex: state.saved.indexOf(imageId),
    memberships: state.boards
      .filter((b) => b.imageIds.includes(imageId))
      .map((b) => ({ boardId: b.id, index: b.imageIds.indexOf(imageId) })),
  }
}

export const unsave = (state, imageId) => ({
  ...state,
  saved: state.saved.filter((id) => id !== imageId),
  boards: state.boards.map((b) =>
    b.imageIds.includes(imageId)
      ? { ...b, imageIds: b.imageIds.filter((id) => id !== imageId), updatedAt: Date.now() }
      : b,
  ),
})

export const restoreSaved = (state, { imageId, savedIndex, memberships }) => {
  const positions = new Map(memberships.map((m) => [m.boardId, m.index]))
  return {
    ...state,
    saved: insertAt(state.saved, imageId, savedIndex),
    boards: state.boards.map((b) =>
      positions.has(b.id) ? { ...b, imageIds: insertAt(b.imageIds, imageId, positions.get(b.id)) } : b,
    ),
  }
}

export const addToBoard = (state, boardId, imageId, index = 0) => {
  if (!state.boards.some((b) => b.id === boardId)) return state
  return updateBoard(save(state, imageId), boardId, (b) => ({
    imageIds: insertAt(b.imageIds, imageId, index),
  }))
}

export const removeFromBoard = (state, boardId, imageId) =>
  updateBoard(state, boardId, (b) => ({ imageIds: b.imageIds.filter((id) => id !== imageId) }))

const cleanBoardFields = ({ name, description = '', private: isPrivate = false }) => ({
  name: name.trim().slice(0, LIMITS.boardName),
  description: description.trim().slice(0, LIMITS.boardDescription),
  private: Boolean(isPrivate),
})

export const createBoard = (state, id, fields) => {
  const now = Date.now()
  const board = { id, ...cleanBoardFields(fields), imageIds: [], createdAt: now, updatedAt: now }
  return { ...state, boards: [board, ...state.boards] }
}

export const editBoard = (state, boardId, fields) => updateBoard(state, boardId, () => cleanBoardFields(fields))

export const deleteBoard = (state, boardId) => ({
  ...state,
  boards: state.boards.filter((b) => b.id !== boardId),
})

export const addComment = (state, imageId, id, body) => {
  const comment = { id, text: body.trim().slice(0, LIMITS.comment), createdAt: Date.now() }
  if (!comment.text) return state
  return { ...state, comments: { ...state.comments, [imageId]: [...(state.comments[imageId] || []), comment] } }
}

export const deleteComment = (state, imageId, commentId) => ({
  ...state,
  comments: { ...state.comments, [imageId]: (state.comments[imageId] || []).filter((c) => c.id !== commentId) },
})

export function addRecentSearch(state, query) {
  const q = query.trim().slice(0, 80)
  if (!q) return state
  const rest = state.recentSearches.filter((s) => s.toLowerCase() !== q.toLowerCase())
  return { ...state, recentSearches: [q, ...rest].slice(0, 8) }
}

export const removeRecentSearch = (state, query) => ({
  ...state,
  recentSearches: state.recentSearches.filter((s) => s !== query),
})

export const clearRecentSearches = (state) => ({ ...state, recentSearches: [] })
