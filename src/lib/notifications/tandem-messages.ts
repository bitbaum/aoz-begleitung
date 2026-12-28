/**
 * "You have a new message in your tandem" — to the OTHER member of the pair,
 * through `deliverPersonal` (opt-out per person on `NOTIFICATION_LISTS.tandem`,
 * confirmed address only, never a simulated person).
 *
 * Throttled by the delivery period: one mail per recipient, per tandem, per
 * day (`tandemMailPeriodKey`), however many messages arrive. The subject and
 * body never carry the message — only that there is one; it is read on a lock
 * screen. A client gets it in their language (`reminderLocale`), a volunteer
 * in German like the rest of their area.
 */
import { STAFF_INTL } from '@/lib/config/staff-language'
import { getAppUrl } from '@/lib/config/app-url'
import { createTranslator, LOCALES } from '@/lib/i18n'
import {
  tandemMailPeriodKey,
  tandemMailRecipient,
  type TandemThreadSubject,
} from '@/lib/tandem/thread'
import { deliverPersonal, type DeliveryOutcome } from './deliver'
import { reminderLocale } from './expiry-reminders'
import { NOTIFICATION_LISTS } from './lists'

export interface TandemMailSubject extends TandemThreadSubject {
  residentLanguages: readonly string[]
  residentPlaceholder: boolean
}

/** German, for the volunteer. Never the message itself. */
export const VOLUNTEER_TANDEM_MAIL = {
  subject: 'Neue Nachricht in Ihrem Tandem',
  preheader: 'Im Tandem wartet eine Nachricht auf Sie.',
  heading: 'Neue Nachricht',
  body: 'Ihre Tandem-Partnerin oder Ihr Tandem-Partner hat Ihnen geschrieben.',
  action: 'Nachricht lesen',
  reason: 'Sie erhalten diese E-Mail, weil Sie in einem Tandem mitmachen. Höchstens eine pro Tag.',
  unsubscribe: 'Diese Benachrichtigungen abbestellen',
} as const

/** Pure: the client's mail words, in their language. */
export function clientTandemMail(languages: readonly string[]) {
  const locale = reminderLocale(languages)
  const t = createTranslator(locale)
  return {
    lang: LOCALES[locale].intlTag,
    dir: LOCALES[locale].dir,
    subject: t('notify.tandem.subject'),
    preheader: t('notify.tandem.preheader'),
    heading: t('notify.tandem.heading'),
    body: t('notify.tandem.body'),
    action: t('notify.tandem.action'),
    reason: t('notify.tandem.reason'),
    unsubscribe: t('notify.tandem.unsubscribe'),
  }
}

export async function notifyTandemMessage(
  subject: TandemMailSubject,
  author: 'CLIENT' | 'VOLUNTEER',
  now: Date = new Date(),
): Promise<DeliveryOutcome | 'skipped'> {
  const recipient = tandemMailRecipient(subject, author)
  if (!recipient) return 'skipped'
  if (recipient.kind === 'resident' && subject.residentPlaceholder) return 'skipped'

  const periodKey = tandemMailPeriodKey(subject.id, now)
  if (recipient.kind === 'resident') {
    const words = clientTandemMail(subject.residentLanguages)
    return deliverPersonal({
      subscriber: { kind: 'resident', id: recipient.residentId },
      list: NOTIFICATION_LISTS.tandem,
      periodKey,
      subject: words.subject,
      content: {
        lang: words.lang,
        dir: words.dir,
        preheader: words.preheader,
        heading: words.heading,
        blocks: [
          { type: 'paragraph', text: words.body },
          {
            type: 'button',
            label: words.action,
            url: `${getAppUrl()}/portal/tandem/${subject.id}`,
          },
        ],
        footer: { reason: words.reason },
      },
      unsubscribeLabel: words.unsubscribe,
    })
  }
  const words = VOLUNTEER_TANDEM_MAIL
  return deliverPersonal({
    subscriber: { kind: 'staff', id: recipient.userId },
    list: NOTIFICATION_LISTS.tandem,
    periodKey,
    subject: words.subject,
    content: {
      lang: STAFF_INTL,
      preheader: words.preheader,
      heading: words.heading,
      blocks: [
        { type: 'paragraph', text: words.body },
        {
          type: 'button',
          label: words.action,
          url: `${getAppUrl()}/freiwillig/tandem/${subject.id}`,
        },
      ],
      footer: { reason: words.reason },
    },
    unsubscribeLabel: words.unsubscribe,
  })
}
