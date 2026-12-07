import { ORG_CONTACT } from '@/lib/config/organization'
import type { Translator } from '@/lib/i18n'
import { officeHoursText } from '@/lib/i18n/org-contact'

/** Contact sentence with org phone/email from `ORG_CONTACT` SSOT. */
export function contactFallbackSentence(t: Translator): string {
  return `${t('contact.fallbackLead')} ${ORG_CONTACT.maintenancePhone} (${officeHoursText(t)}) ${t('contact.fallbackOr')} ${ORG_CONTACT.maintenanceEmail}.`
}
