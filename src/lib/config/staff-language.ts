/**
 * The language this organisation's staff work in: one per installation, set in
 * its preset. The texts themselves are swapped when the product is built
 * (`scripts/staff-language`); this is for what a build cannot swap: dates,
 * numbers, and texts that come from the clients' dictionaries.
 */
import { LOCALES } from '@/lib/i18n/locales'
import { BRAND } from './brand'

export const STAFF_LANGUAGE = BRAND.staffLanguage

/** For Intl, and for `lang` on text that leaves the page (mails, letters). */
export const STAFF_INTL = LOCALES[STAFF_LANGUAGE].intlTag
