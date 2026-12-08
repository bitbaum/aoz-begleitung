import { describe, expect, it } from 'vitest'
import { createTranslator } from '@/lib/i18n'
import { LOCALES, type LocaleId } from '@/lib/i18n/locales'
import { balanceSentence } from '../balance-sentence'
import { formatRappenIn } from '../money'

const say = (rappen: number, locale: LocaleId) =>
  balanceSentence(rappen, createTranslator(locale), LOCALES[locale].intlTag)

/** Swiss and French number formats use (narrow) no-break spaces; compare on plain ones. */
const plain = (s: string) => s.replace(/[  ]/g, ' ')

describe('balanceSentence', () => {
  it('reads as a sentence in German, with the amount in the de-CH format', () => {
    expect(plain(say(-50, 'de'))).toBe('Sie schulden noch Geld: CHF 0.50.')
    expect(plain(say(123450, 'de'))).toBe("Sie bekommen noch Geld: CHF 1'234.50.")
    expect(say(0, 'de')).toBe('Alles beglichen.')
  })

  it("formats the amount in the reader's locale", () => {
    // fr-CH puts the currency after the amount (CLDR).
    expect(plain(say(-50, 'fr'))).toBe("Vous devez de l'argent: 0.50 CHF.")
    expect(plain(say(-50, 'en'))).toBe('You owe money: CHF 0.50.')
    // Arabic: the Arabic phrase, then the amount as ICU writes it for `ar`.
    expect(say(-50, 'ar')).toBe(`عليك مبلغ: ${formatRappenIn(50, 'ar')}.`)
    expect(say(-50, 'ar')).toContain('0.50')
  })

  it('is never written in capitals (the chip it replaced shouted)', () => {
    for (const locale of ['de', 'en', 'fr', 'tr'] as const) {
      const text = say(-50, locale)
      expect(text).not.toBe(text.toUpperCase())
    }
  })

  it('never shows a minus sign: the sentence already says who owes', () => {
    expect(say(-50, 'de')).not.toContain('-')
    expect(plain(formatRappenIn(5, 'de-CH'))).toBe('CHF 0.05')
  })
})
