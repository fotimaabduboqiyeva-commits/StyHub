export const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] || '')
    .join('')
    .toUpperCase() || '?'

export const cx = (...classes) => classes.filter(Boolean).join(' ')
