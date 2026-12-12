// Tracks open overlays so only the top-most one reacts to the keyboard,
// and locks page scrolling while at least one is open.
const stack = []

function lockScroll() {
  const root = document.documentElement
  const gap = window.innerWidth - root.clientWidth
  root.style.overflow = 'hidden'
  if (gap > 0) document.body.style.paddingRight = `${gap}px`
}

function unlockScroll() {
  document.documentElement.style.overflow = ''
  document.body.style.paddingRight = ''
}

export function pushDialog(token) {
  if (stack.length === 0) lockScroll()
  stack.push(token)
}

export function popDialog(token) {
  const index = stack.indexOf(token)
  if (index === -1) return
  stack.splice(index, 1)
  if (stack.length === 0) unlockScroll()
}

export const isTopDialog = (token) => stack[stack.length - 1] === token
export const hasOpenDialog = () => stack.length > 0
