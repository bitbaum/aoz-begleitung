/**
 * What happened in a tandem, told to the person it concerns: a proposal, a
 * start, a meeting, a check-in, an end. Each step used to be visible only to
 * somebody who opened the page by chance.
 *
 * The mail says THAT something waits, never a name, a place or a time: it is
 * read on a lock screen. The client gets it in their language, the volunteer
 * in German. Same list as the pair's messages, so one unsubscribe covers both.
 */
import { getAppUrl } from '@/lib/config/app-url'
import { createTranslator, LOCALES } from '@/lib/i18n'
import type { LocaleId } from '@/lib/i18n/locales'
import type { MessageKey } from '@/lib/i18n/dictionaries/de'
import { logger } from '@/lib/logger'
import { loadThreadSubject } from '@/lib/tandem/messages'
import type { TandemSide } from '@/lib/tandem/plan'
import { tandemMailRecipient } from '@/lib/tandem/thread'
import { deliverPersonal, type DeliveryOutcome } from './deliver'
import { reminderLocale } from './expiry-reminders'
import { NOTIFICATION_LISTS } from './lists'

export type TandemEvent =
  | 'PROPOSAL'
  | 'STARTED'
  | 'NOT_STARTED'
  | 'MEETING_PROPOSED'
  | 'MEETING_AGREED'
  | 'MEETING_CANCELLED'
  | 'MEETING_TOMORROW'
  | 'CHECK_IN'
  | 'ENDED'

const SUBJECT_KEYS: Record<TandemEvent, MessageKey> = {
  PROPOSAL: 'notify.tandem.proposal',
  STARTED: 'notify.tandem.started',
  NOT_STARTED: 'notify.tandem.notStarted',
  MEETING_PROPOSED: 'notify.tandem.meetingProposed',
  MEETING_AGREED: 'notify.tandem.meetingAgreed',
  MEETING_CANCELLED: 'notify.tandem.meetingCancelled',
  MEETING_TOMORROW: 'notify.tandem.meetingTomorrow',
  CHECK_IN: 'notify.tandem.checkIn',
  ENDED: 'notify.tandem.ended',
}

/** Pure: the words of one event, in one language. */
export function tandemEventMail(event: TandemEvent, locale: LocaleId) {
  const t = createTranslator(locale)
  return {
    lang: LOCALES[locale].intlTag,
    dir: LOCALES[locale].dir,
    subject: t(SUBJECT_KEYS[event]),
    body: t('notify.tandem.eventBody'),
    action: t('notify.tandem.open'),
    reason: t('notify.tandem.eventReason'),
    unsubscribe: t('notify.tandem.unsubscribe'),
  }
}

/**
 * Tell one side. `about` makes the mail once-only for that thing (a plan, a
 * review date). Never throws: the step itself is already saved.
 */
export async function notifyTandemEvent(
  tandemId: string,
  to: TandemSide,
  event: TandemEvent,
  about: string = tandemId,
): Promise<DeliveryOutcome | 'skipped'> {
  try {
    const subject = await loadThreadSubject(tandemId)
    if (!subject) return 'skipped'
    // The rule names the OTHER member of whoever wrote, so ask as the other side.
    const recipient = tandemMailRecipient(subject, to === 'CLIENT' ? 'VOLUNTEER' : 'CLIENT')
    if (!recipient) return 'skipped'
    const client = recipient.kind === 'resident'
    if (client && subject.residentPlaceholder) return 'skipped'

    const words = tandemEventMail(event, client ? reminderLocale(subject.residentLanguages) : 'de')
    return await deliverPersonal({
      subscriber: client
        ? { kind: 'resident', id: recipient.residentId }
        : { kind: 'staff', id: recipient.userId },
      list: NOTIFICATION_LISTS.tandem,
      periodKey: `${event}:${about}`,
      subject: words.subject,
      content: {
        lang: words.lang,
        dir: words.dir,
        preheader: words.body,
        heading: words.subject,
        blocks: [
          { type: 'paragraph', text: words.body },
          {
            type: 'button',
            label: words.action,
            url: `${getAppUrl()}${client ? '/portal/tandem' : '/freiwillig'}`,
          },
        ],
        footer: { reason: words.reason },
      },
      unsubscribeLabel: words.unsubscribe,
    })
  } catch (error) {
    logger.errorWithCause('Tandem notice failed', error, { tandemId, event })
    return 'failed'
  }
}
