/**
 * Mail for housing operations — the fleet layout (`renderMail`), German,
 * because both recipients are staff-side: an inspector and a new inspector
 * account. Pure: builds `{ subject, html, text }`; sending is the caller's.
 *
 * What these mails do NOT carry: any resident's name. An inspector learns the
 * address, the room and the window, which is what a visit needs.
 */

import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { renderMail, type MailBrand } from '@bitbaum/mail-kit'
import { BRAND } from '@/lib/config/brand'
import { getAppUrl } from '@/lib/config/app-url'
import { EMAIL_COLORS } from '@/lib/email/tokens'
import { formatZurichDateTime } from '@/lib/utils/local-time'
import { formatWindow } from './format'

function mailBrand(): MailBrand {
  return {
    name: BRAND.productName,
    url: getAppUrl(),
    accent: EMAIL_COLORS.info,
    onAccent: EMAIL_COLORS.onAccent,
  }
}

export interface RenderedHousingMail {
  subject: string
  html: string
  text: string
}

export function inspectionAssignedMail(data: {
  inspectionId: string
  kindLabel: string
  address: string
  unitCode: string
  spotLabel: string | null
  from: Date
  until: Date
  rescheduled: boolean
}): RenderedHousingMail {
  const link = `${getAppUrl()}/inspections/${data.inspectionId}`
  const when = formatWindow(data.from, data.until)
  const where = data.spotLabel
    ? `${data.address} (${data.unitCode}, ${data.spotLabel})`
    : `${data.address} (${data.unitCode})`
  const subject = data.rescheduled
    ? `Neuer Termin: ${data.kindLabel}, ${when}`
    : `Inspektion: ${data.kindLabel}, ${when}`
  const { html, text } = renderMail(mailBrand(), {
    lang: STAFF_LANGUAGE,
    preheader: `${where} — ${when}`,
    heading: data.rescheduled
      ? 'Der Termin wurde verschoben'
      : 'Ihnen wurde eine Inspektion zugewiesen',
    blocks: [
      { type: 'paragraph', text: `**${data.kindLabel}**` },
      { type: 'list', items: [`Wann: ${when}`, `Wo: ${where}`] },
      {
        type: 'paragraph',
        text: 'Die Bewohner*innen der Wohnung sind über Ihren Besuch informiert. Die Checkliste füllen Sie im Portal aus.',
      },
      { type: 'button', label: 'Checkliste öffnen', url: link },
    ],
    footer: {
      reason: `Sie erhalten diese E-Mail, weil Ihnen bei ${BRAND.orgName} eine Inspektion zugewiesen wurde.`,
      unsubscribe: null,
    },
  })
  return { subject, html, text }
}

/** To the inspector who was booked and is not coming any more. */
export function inspectionWithdrawnMail(data: {
  kindLabel: string
  address: string
  unitCode: string
  from: Date
  until: Date
  /** Somebody else takes the visit; otherwise it does not happen at all. */
  reassigned: boolean
}): RenderedHousingMail {
  const when = formatWindow(data.from, data.until)
  const where = `${data.address} (${data.unitCode})`
  const subject = `Abgesagt: ${data.kindLabel}, ${when}`
  const { html, text } = renderMail(mailBrand(), {
    lang: STAFF_LANGUAGE,
    preheader: `${where} — ${when}`,
    heading: 'Dieser Termin entfällt für Sie',
    blocks: [
      { type: 'paragraph', text: `**${data.kindLabel}**` },
      { type: 'list', items: [`Wann: ${when}`, `Wo: ${where}`] },
      {
        type: 'paragraph',
        text: data.reassigned
          ? 'Die Inspektion übernimmt jemand anderes. Sie müssen nichts tun.'
          : 'Die Inspektion wurde abgesagt. Sie müssen nichts tun.',
      },
    ],
    footer: {
      reason: `Sie erhalten diese E-Mail, weil Ihnen bei ${BRAND.orgName} eine Inspektion zugewiesen war.`,
      unsubscribe: null,
    },
  })
  return { subject, html, text }
}

export function inspectorClaimMail(data: {
  name: string
  claimUrl: string
  invitedByName: string
  expiresAt: Date
}): RenderedHousingMail {
  const subject = `Zugang zu ${BRAND.productName} für Inspektionen`
  const { html, text } = renderMail(mailBrand(), {
    lang: STAFF_LANGUAGE,
    preheader: 'Richten Sie Ihren Zugang ein, um zugewiesene Inspektionen zu sehen.',
    heading: `Willkommen, ${data.name}`,
    blocks: [
      {
        type: 'paragraph',
        text: `${data.invitedByName} hat für Sie einen Zugang bei ${BRAND.orgName} eingerichtet. Damit sehen Sie die Inspektionen, die Ihnen zugewiesen werden, und füllen die Checklisten aus.`,
      },
      { type: 'button', label: 'Zugang einrichten', url: data.claimUrl },
      {
        type: 'note',
        text: `Der Link gilt einmal und bis ${formatZurichDateTime(data.expiresAt)}.`,
      },
    ],
    footer: {
      reason: `Sie erhalten diese E-Mail, weil ${BRAND.orgName} Sie als Inspektor*in erfasst hat.`,
      unsubscribe: null,
    },
  })
  return { subject, html, text }
}
