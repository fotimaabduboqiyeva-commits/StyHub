// Fails when a value of the Uzbek dictionary still uses the pre-2026 spelling (o‘ g‘ sh ch). Usage: npm run check:uz
import { pathToFileURL } from 'node:url'
import path from 'node:path'
const dict = (await import(pathToFileURL(path.resolve('src/i18n/uz.js')))).default // includes account.uz.js and theme.uz.js
let bad = 0
for (const [key, value] of Object.entries(dict)) {
  for (const text of typeof value === 'string' ? [value] : Object.values(value)) {
    const clean = text.replace(/\{\w+\}|Unsplash/g, '')
    if (/[oOgG][‘ʻ'`]|[Ss][Hh]|[Cc][Hh]|‘/.test(clean)) { bad += 1; console.log(key, '=>', text) }
  }
}
console.log('values with old spelling:', bad, '| apostrophe words:', [...new Set(JSON.stringify(dict).match(/[A-Za-zöğşçÖĞŞÇ]+’[a-zöğşç]+/g))].join(' '))
