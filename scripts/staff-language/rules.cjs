/** What the build adds for an organisation that does not work in German. @see texts.cjs */
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')

/** The language in the organisation's preset. German when there is none. */
function staffLanguageOf(brand) {
  const preset = path.join(ROOT, `src/lib/config/operators/${brand}.ts`)
  if (!/^\w+$/.test(brand ?? '') || !fs.existsSync(preset)) return 'de'
  return /^ {2}staffLanguage: '(\w+)'/m.exec(fs.readFileSync(preset, 'utf8'))?.[1] ?? 'de'
}

const catalogueOf = (language) => path.join(ROOT, `src/lib/i18n/staff/${language}.json`)

function staffLanguageRules(brand) {
  const language = staffLanguageOf(brand)
  if (language === 'de') return {}
  const rule = {
    condition: { not: 'foreign' },
    loaders: [
      { loader: path.join(__dirname, 'loader.cjs'), options: { catalogue: catalogueOf(language) } },
    ],
  }
  return { '*.ts': rule, '*.tsx': rule }
}

module.exports = { catalogueOf, staffLanguageOf, staffLanguageRules }
