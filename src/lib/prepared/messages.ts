import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { languageName } from '@/lib/career/cv-model'
import { createTranslator, LOCALES, type LocaleId, type Translator } from '@/lib/i18n'
import type { MessageKey } from '@/lib/i18n'
import { reminderLocale } from '@/lib/notifications/expiry-reminders'

/**
 * What a colleague would write to a client anyway, already written.
 *
 * Fixed texts, not a model: they are the same for everybody, they exist in the
 * client's language, and no word about a person leaves the product. The
 * colleague reads German, changes what they like, and sends.
 */
export const CLIENT_MESSAGES = [
  'request',
  'proposal',
  'interview',
  'start',
  'settling',
  'checkIn',
  'followUp',
  'permit',
  'insurance',
  'goal',
] as const
export type ClientMessageId = (typeof CLIENT_MESSAGES)[number]

export interface Translation {
  locale: LocaleId
  /** What the colleague calls the language: «Ukrainisch». */
  name: string
  dir: 'ltr' | 'rtl'
  text: string
}

export interface ClientMessage {
  text: string
  /** The same in the client's language; null when that is German. */
  translation: Translation | null
}

/** The values of a text, which may themselves need the language. */
export type MessageValues = (t: Translator, intlTag: string) => Record<string, string>

export function clientMessage(
  id: ClientMessageId,
  person: { name: string; languages?: readonly string[] | null },
  sender: string,
  values: MessageValues = () => ({}),
): ClientMessage {
  const write = (locale: LocaleId) => {
    const t = createTranslator(locale)
    return fill([t('prepared.greeting'), t(`prepared.${id}` as MessageKey), sender].join('\n\n'), {
      name: person.name,
      ...values(t, LOCALES[locale].intlTag),
    })
  }
  const locale = reminderLocale(person.languages)
  return {
    text: write(STAFF_LANGUAGE),
    translation:
      locale === STAFF_LANGUAGE
        ? null
        : {
            locale,
            name: languageName(locale, STAFF_LANGUAGE),
            dir: LOCALES[locale].dir,
            text: write(locale),
          },
  }
}

/** One pass, so a value that itself contains braces stays as it is. */
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole)
}
