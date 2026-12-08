/**
 * Words for the career page of the portal (`profile.career.*`).
 *
 * One typed accessor rather than a hundred-line label object: the suffix
 * type is derived from the German dictionary, so a missing or misspelled key
 * fails to compile, and the components stay readable.
 */

import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'
import { LOCALES, type LocaleId } from './locales'
import { CAREER_LANGUAGE_CODES } from '@/lib/config/career'

type Suffix<K> = K extends `profile.career.${infer S}` ? S : never
export type CareerKey = Suffix<MessageKey>

export type CareerTranslator = (key: CareerKey) => string

export function careerTranslator(t: Translator): CareerTranslator {
  return (key) => t(`profile.career.${key}` as MessageKey)
}

/** Language names in the reader's language, for the language picker. */
export function careerLanguageNames(
  locale: LocaleId,
  extraCodes: readonly string[] = [],
): { code: string; name: string }[] {
  let display: Intl.DisplayNames | null = null
  try {
    display = new Intl.DisplayNames([LOCALES[locale].intlTag], { type: 'language' })
  } catch {
    display = null
  }
  const codes = Array.from(new Set([...CAREER_LANGUAGE_CODES, ...extraCodes]))
  return codes
    .map((code) => ({ code, name: display?.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, LOCALES[locale].intlTag))
}

/** Month names in the reader's language, January first. */
export function monthNames(locale: LocaleId): string[] {
  const format = new Intl.DateTimeFormat(LOCALES[locale].intlTag, {
    month: 'long',
    timeZone: 'UTC',
  })
  return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2024, i, 1))))
}
