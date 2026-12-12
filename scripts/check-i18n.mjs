// Verifies that the three dictionaries agree and that every key used in the source exists.
// Usage: npm run check:i18n
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DICTIONARIES, FALLBACK, LANGUAGES, PLACEHOLDER } from '../src/i18n/core.js'
import { CATEGORIES } from '../src/data/categories.js'

// Forms each language needs for whole and fractional numbers.
const PLURAL_FORMS = { en: ['one', 'other'], uz: ['one', 'other'], ru: ['one', 'few', 'many', 'other'] }

const problems = []
const english = DICTIONARIES[FALLBACK]
const forms = (entry) => (typeof entry === 'string' ? [entry] : Object.values(entry))
const placeholders = (text) => [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))].sort().join(', ')

for (const { code } of LANGUAGES) {
  const dictionary = DICTIONARIES[code]
  Object.keys(english)
    .filter((key) => !(key in dictionary))
    .forEach((key) => problems.push(`${code}: missing ${key}`))
  Object.keys(dictionary)
    .filter((key) => !(key in english))
    .forEach((key) => problems.push(`${code}: unknown ${key}`))

  for (const [key, entry] of Object.entries(dictionary)) {
    if (!(key in english)) continue
    if (typeof entry !== typeof english[key]) problems.push(`${code}: ${key} differs in plurality`)
    if (typeof entry !== 'string') {
      const missing = PLURAL_FORMS[code].filter((form) => !entry[form])
      if (missing.length) problems.push(`${code}: ${key} lacks plural form(s) ${missing.join(', ')}`)
    }
    const expected = placeholders(forms(english[key])[0])
    for (const text of forms(entry)) {
      if (!text.trim()) problems.push(`${code}: ${key} is empty`)
      if (placeholders(text) !== expected) {
        problems.push(`${code}: ${key} has {${placeholders(text)}}, English has {${expected}}`)
      }
      // One apostrophe style: U+2018 after o/g, U+2019 elsewhere.
      if (code === 'uz' && /['`ʻʼ]|[ogOG]’|(?<![ogOG])‘/.test(text)) {
        problems.push(`uz: ${key} has an inconsistent apostrophe: ${text}`)
      }
    }
  }
}

for (const category of CATEGORIES) {
  if (english[`category.${category.slug}.name`] !== category.name) problems.push(`en: ${category.slug} name differs`)
  if (english[`category.${category.slug}.tagline`] !== category.tagline) {
    problems.push(`en: ${category.slug} tagline differs`)
  }
}

const source = fileURLToPath(new URL('../src', import.meta.url))
const files = readdirSync(source, { recursive: true })
  .map(String)
  .filter((file) => /\.jsx?$/.test(file) && !/^i18n[\\/](en|ru|uz)\.js$/.test(file))
// Keys written literally, e.g. t('a.b'), msg('a.b'), labelKey: 'a.b'.
const namespaces = [...new Set(Object.keys(english).map((key) => key.split('.')[0]))].join('|')
const literal = new RegExp(`['"\`]((?:${namespaces})\\.[\\w.-]*\\w)['"\`]`, 'g')
const used = new Set()
for (const file of files) {
  for (const [, key] of readFileSync(join(source, file), 'utf8').matchAll(literal)) {
    used.add(key)
    if (!(key in english)) problems.push(`${file}: unknown key ${key}`)
  }
}
// Built from a variable, so they cannot be found literally.
const dynamic = /^(category\.[\w-]+\.(name|tagline)|time\.\w+|search\.kind\.\w+|account\.error\.\w+|admin\.stat\.\w+|admin\.sort\.\w+|admin\.action\.[\w.]+|author\.\w+\.bio)$/
Object.keys(english)
  .filter((key) => !used.has(key) && !dynamic.test(key))
  .forEach((key) => problems.push(`unused key ${key}`))

if (problems.length) {
  console.error(problems.join('\n'))
  console.error(`\n${problems.length} problem(s) found.`)
  process.exit(1)
}
console.log(
  `OK: ${LANGUAGES.length} languages, ${Object.keys(english).length} keys each, matching placeholders and plural forms.`,
)
