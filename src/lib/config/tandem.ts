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
  'PAPERWORK',
  'FLAT_SEARCH',
  'LEISURE',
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
  PAPERWORK: 'Briefe & Formulare',
  FLAT_SEARCH: 'Wohnungssuche',
  LEISURE: 'Freizeit zusammen',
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
  DECLINED: 'Nicht dabei',
}

/**
 * Allowed moves. PAUSED means no NEW proposals: a running tandem goes on and
 * the person can still sign in. DECLINED is final and closes the account, so
 * the coordination can always take somebody out.
 */
export const TANDEM_VOLUNTEER_TRANSITIONS: Record<
  TandemVolunteerStatusId,
  readonly TandemVolunteerStatusId[]
> = {
  APPLIED: ['VETTED', 'DECLINED'],
  VETTED: ['ACTIVE', 'DECLINED'],
  ACTIVE: ['PAUSED', 'DECLINED'],
  PAUSED: ['ACTIVE', 'DECLINED'],
  DECLINED: [],
}

/** Weeks from start to the first "how is it going?" review. */
export const TANDEM_FIRST_REVIEW_WEEKS = 6

/** Weeks between later check-ins, once the first one is answered. */
export const TANDEM_NEXT_REVIEW_WEEKS = 12

/**
 * What the programme asks of a volunteer. From the operator's own flyer
 * (AOZ-Tandemprogramm für Geflüchtete, 2025-01).
 */
export const TANDEM_COMMITMENT = {
  meetingsPerMonth: '3–4',
  minMonths: 6,
  minAge: 18,
  germanLevel: 'B1',
} as const

/** After how many days the coordination is told that something stands still. */
export const TANDEM_ATTENTION_DAYS = {
  /** An unanswered proposal. */
  proposal: 7,
  /** A new pair without a meeting, planned or held. */
  firstMeeting: 10,
  /** A running pair without a meeting, planned or held. */
  quiet: 28,
  /** An invited volunteer who has not signed in. */
  signIn: 7,
} as const

/** The three answers to "how is it going?". No words are asked for. */
export const TANDEM_CHECK_IN_ANSWERS = ['GOOD', 'OKAY', 'TALK'] as const
export type TandemCheckInAnswer = (typeof TANDEM_CHECK_IN_ANSWERS)[number]

/** The pair's shared aim, one line. */
export const TANDEM_FOCUS_MAX = 120
export const TANDEM_PLACE_MAX = 120

/** A closed tandem stays visible to both for this long, so it does not just vanish. */
export const TANDEM_ENDED_VISIBLE_DAYS = 30

/** A meeting line: two short lines, never content about the client's life. */
export const TANDEM_MEETING_NOTE_MAX = 160

/** Where the public registration page lives (German); `/<lang>/mitmachen` for the others. */
export const TANDEM_PUBLIC_PATH = '/mitmachen'

/** The volunteer's own area, once their account is active. */
export const TANDEM_VOLUNTEER_HOME = '/freiwillig'
