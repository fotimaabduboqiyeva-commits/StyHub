/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        page: token('page'),
        surface: token('surface'),
        cream: token('cream'),
        beige: token('beige'),
        sand: token('sand'),
        ink: token('ink'),
        muted: token('muted'),
        accent: token('accent'),
        primary: token('primary'),
        line: token('line'),
        danger: token('danger'),
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Manrope Variable"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '1.125rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgb(var(--c-shadow) / 0.05), 0 6px 20px -8px rgb(var(--c-shadow) / 0.14)',
        lift: '0 2px 4px rgb(var(--c-shadow) / 0.06), 0 18px 40px -14px rgb(var(--c-shadow) / 0.28)',
      },
      screens: {
        xs: '440px',
      },
    },
  },
  plugins: [],
}
