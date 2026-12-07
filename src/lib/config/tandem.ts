/**
 * Tandem — one-to-one help from people in the city (PRODUCT-STRATEGY §3.17, B15).
 *
 * Domain configuration: what volunteers can offer, when they are free, which
 * checks the operator requires, and the lifecycle a volunteer moves through.
 * Another operator (student mentoring, prison visitors) swaps these lists.
 *
 * Staff labels are German; the portal and the public page read translated
 * names through `tandem.offer.<id>` / `tandem.slot.<id>` keys.
 */

export const TANDEM_OFFERS = [
  'CONVERSATION',
  'HOMEWORK',
  'CV_APPLICATIONS',
  'COMPUTER',
  'TRADE',
  'SPORT',
  'GETTING_AROUND',
] as const
export type TandemOfferId = (typeof TANDEM_OFFERS)[number]

export const TANDEM_OFFER_LABELS: Record<TandemOfferId, string> = {
  CONVERSATION: 'Gespräch / Deutsch üben',
  HOMEWORK: 'Hausaufgaben',
  CV_APPLICATIONS: 'Lebenslauf & Bewerbungen',
  COMPUTER: 'Computer & Handy',
  TRADE: 'Ein Handwerk',
  SPORT: 'Sport',
  GETTING_AROUND: 'Sich in Zürich zurechtfinden',
}

export const TANDEM_AVAILABILITY = ['WEEKDAY_DAYTIME', 'WEEKDAY_EVENING', 'WEEKEND'] as const
export type TandemSlotId = (typeof TANDEM_AVAILABILITY)[number]

export const TANDEM_SLOT_LABELS: Record<TandemSlotId, string> = {
  WEEKDAY_DAYTIME: 'Werktags tagsüber',
  WEEKDAY_EVENING: 'Werktags abends',
  WEEKEND: 'Wochenende',
}

/**
 * The background checks the operator requires before a volunteer is VETTED.
 * `minorsOnly`: required only for tandems with minors; the coordinator decides
 * whether it applies — the product records that it was seen, never its content.
 */
export const TANDEM_REQUIRED_CHECKS = [
  { id: 'INTRO_TALK', label: 'Erstgespräch geführt', minorsOnly: false },
  { id: 'CODE_OF_CONDUCT', label: 'Verhaltenskodex unterschrieben', minorsOnly: false },
  {
    id: 'SPECIAL_CRIMINAL_RECORD',
    label: 'Sonderprivatauszug gesehen (für Arbeit mit Minderjährigen)',
    minorsOnly: true,
  },
] as const
export type TandemCheckId = (typeof TANDEM_REQUIRED_CHECKS)[number]['id']

export const TANDEM_VOLUNTEER_STATUSES = [
  'APPLIED',
  'VETTED',
  'ACTIVE',
  'PAUSED',
  'DECLINED',
] as const
export type TandemVolunteerStatusId = (typeof TANDEM_VOLUNTEER_STATUSES)[number]

export const TANDEM_VOLUNTEER_STATUS_LABELS: Record<TandemVolunteerStatusId, string> = {
  APPLIED: 'Angemeldet',
  VETTED: 'Geprüft',
  ACTIVE: 'Aktiv',
  PAUSED: 'Pausiert',
  DECLINED: 'Nicht aufgenommen',
}

/** Allowed moves. DECLINED is final; a paused volunteer may come back. */
export const TANDEM_VOLUNTEER_TRANSITIONS: Record<
  TandemVolunteerStatusId,
  readonly TandemVolunteerStatusId[]
> = {
  APPLIED: ['VETTED', 'DECLINED'],
  VETTED: ['ACTIVE', 'DECLINED'],
  ACTIVE: ['PAUSED'],
  PAUSED: ['ACTIVE'],
  DECLINED: [],
}

/** Weeks from start to the first "how is it going?" review. */
export const TANDEM_FIRST_REVIEW_WEEKS = 6

/** A meeting line: two short lines, never content about the client's life. */
export const TANDEM_MEETING_NOTE_MAX = 160

/** Where the public registration page lives (German); `/<lang>/mitmachen` for the others. */
export const TANDEM_PUBLIC_PATH = '/mitmachen'

/** The volunteer's own area, once their account is active. */
export const TANDEM_VOLUNTEER_HOME = '/freiwillig'
