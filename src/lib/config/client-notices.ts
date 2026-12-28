import type { MessageKey } from '@/lib/i18n/dictionaries/de'

/**
 * The things a client is told about, and where each one is read. Outcomes used
 * to be stored and shown on a page nobody had a reason to open again.
 */
export const CLIENT_NOTICES = {
  /** A step on a job or an Einsatz: taken up, moved on, ended, withdrawn. */
  PLACE: { href: '/portal/opportunities', textKey: 'notice.place' },
  /** A place went on the board that meets what they said they want. */
  PLACE_FITS: { href: '/portal/opportunities#passend', textKey: 'notice.placeFits' },
  /** An answer to something they reported or a complaint they made. */
  REPORT: { href: '/portal/reports', textKey: 'notice.report' },
  TRANSFER: { href: '/portal/transfer', textKey: 'notice.transfer' },
  APPOINTMENT: { href: '/portal/team', textKey: 'notice.appointment' },
  /** Somebody of the team said they will help with a goal. */
  GOAL: { href: '/portal#goals', textKey: 'notice.goal' },
  /** An insurance, permit or doctor entry the team checked. */
  DOCUMENT: { href: '/portal/unterlagen', textKey: 'notice.document' },
  /** The team looked at their CV and wrote back. */
  CV: { href: '/portal/arbeit#cv', textKey: 'notice.cv' },
  /** Their suggested activity was published or not. */
  SUGGESTION: { href: '/portal/agenda', textKey: 'notice.suggestion' },
} as const satisfies Record<string, { href: string; textKey: MessageKey }>

export type ClientNoticeKind = keyof typeof CLIENT_NOTICES

/** An unread notice leaves the home after this long; the page itself stays. */
export const CLIENT_NOTICE_DAYS = 30
