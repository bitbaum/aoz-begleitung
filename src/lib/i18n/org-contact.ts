/**
 * The organization's contact sheet and sanctions, in the reader's language.
 *
 * `config/organization.ts` holds the facts — numbers, addresses, office-hour
 * windows — copied from the signed Hausordnung. Its sentences were German,
 * and the help page rendered them straight: the page a resident opens when
 * something is wrong, and the one place a number has to be understood, said
 * "Ausserhalb der Bürozeiten" to someone reading Arabic. The numbers stay in
 * the config (one place to correct them); the words come from here.
 */

import { BRAND } from '@/lib/config/brand'
import { ORG_CONTACT, ORG_CONTACT_CHANNELS, type ContactChannel } from '@/lib/config/organization'
import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'

/** "Office hours: 09:00–11:00 and 14:00–16:00" — the windows from config. */
export function officeHoursText(t: Translator): string {
  const [morning, afternoon] = ORG_CONTACT.officeHourWindows
  return t('help.officeHours').replace('«0»', morning).replace('«1»', afternoon)
}

const CHANNEL_KEYS: Record<
  ContactChannel['id'],
  { label: MessageKey; value?: MessageKey; sublabel?: MessageKey }
> = {
  conflict: {
    label: 'help.channel.conflict.label',
    value: 'help.channel.conflict.value',
    sublabel: 'help.channel.conflict.sublabel',
  },
  // Sublabel is the office hours, phrased per language below.
  repair: { label: 'help.channel.repair.label' },
  email: { label: 'help.channel.email.label', sublabel: 'help.channel.email.sublabel' },
  notice: {
    label: 'help.channel.notice.label',
    value: 'help.channel.notice.value',
    sublabel: 'help.channel.notice.sublabel',
  },
}

export interface TranslatedChannel {
  id: ContactChannel['id']
  icon: string
  label: string
  value: string
  sublabel?: string
}

/** The help page's contact list, same order and same numbers as the config. */
export function contactChannels(t: Translator): TranslatedChannel[] {
  return ORG_CONTACT_CHANNELS.map((channel) => {
    const keys = CHANNEL_KEYS[channel.id]
    return {
      id: channel.id,
      icon: channel.icon,
      label: t(keys.label),
      value: keys.value ? t(keys.value) : channel.value,
      sublabel:
        channel.id === 'repair'
          ? officeHoursText(t)
          : keys.sublabel
            ? t(keys.sublabel)
            : channel.sublabel,
    }
  })
}

export function emergencyContact(t: Translator) {
  return {
    police: t('help.emergency.police'),
    policeNumber: ORG_CONTACT.emergency.policeNumber,
    orgLabel: t('help.emergency.orgLine').replace('«0»', BRAND.orgName),
    orgNumber: ORG_CONTACT.emergency.orgNumber,
    orgHours: t('help.emergency.orgHours'),
  }
}

/** Sanctions, shown with the rule book. Wording follows the signed Hausordnung. */
export function enforcementText(t: Translator): { title: string; paragraphs: string[] } {
  return {
    title: t('rules.enforcement.title'),
    paragraphs: [
      t('rules.enforcement.law'),
      t('rules.enforcement.houseRules').replace('«0»', BRAND.orgName),
      t('rules.enforcement.charges'),
    ],
  }
}
