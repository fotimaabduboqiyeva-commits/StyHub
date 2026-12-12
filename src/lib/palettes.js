// Colour themes. The tokens themselves live in src/index.css; "swatch" and "page" only paint the picker
// and the browser's theme-color. The default (warm) has no data-theme attribute.
export const PALETTES = [
  { id: 'warm', swatch: '#80583E', page: '#FAF8F5', pageDark: '#1B1613' },
  { id: 'rose', swatch: '#A8335C', page: '#FDF6F8', pageDark: '#1D1217' },
  { id: 'ocean', swatch: '#1D5E91', page: '#F4F9FC', pageDark: '#0E161E' },
  { id: 'forest', swatch: '#2C6940', page: '#F5F9F4', pageDark: '#111812' },
  { id: 'violet', swatch: '#6938AA', page: '#F9F6FD', pageDark: '#16111E' },
  { id: 'sunset', swatch: '#B24A1C', page: '#FFF7F1', pageDark: '#1E140E' },
]

export const isPalette = (id) => PALETTES.some((p) => p.id === id)
export const paletteById = (id) => PALETTES.find((p) => p.id === id) || PALETTES[0]
