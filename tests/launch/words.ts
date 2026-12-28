import { readFileSync } from 'node:fs'
import { de } from '../../src/lib/i18n/dictionaries/de'
import { en } from '../../src/lib/i18n/dictionaries/en'
import { fr } from '../../src/lib/i18n/dictionaries/fr'
import { catalogueOf, staffLanguageOf } from '../../scripts/staff-language/rules.cjs'

const language = staffLanguageOf(process.env.NEXT_PUBLIC_BRAND)
const catalogue: Record<string, string> =
  language === 'de' ? {} : JSON.parse(readFileSync(catalogueOf(language), 'utf8'))

/** Some words the staff side shares with the clients: those are in the dictionaries. */
function shared(german: string): string | undefined {
  const key = (Object.keys(de) as (keyof typeof de)[]).find((name) => de[name] === german)
  return key && (language === 'en' ? en : fr)[key]
}

function textFor(german: string): string {
  const text = language === 'de' ? german : (catalogue[german] ?? shared(german))
  if (text === undefined) throw new Error(`No ${language} for «${german}»`)
  return text
}

/**
 * What the staff side says here for this German text. The rehearsal is written
 * once, in the language of the source, and walked in the organisation's own.
 */
export const say = (german: string, ...values: string[]): string =>
  textFor(german).replace(/\{(\d+)\}/g, (_, index) => values[Number(index)] ?? '')

/** The same as a pattern: the words before the first value. */
export const saying = (german: string): RegExp =>
  new RegExp(
    textFor(german)
      .split(/\{\d+\}/)[0]
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  )

/** For pages shared with clients, which may follow the reader's own language. */
export const either = (german: string): RegExp => new RegExp(`^(${german}|${say(german)})$`)
