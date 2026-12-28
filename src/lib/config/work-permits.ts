/**
 * Work permits and the board — a LABEL for the reader, never a verdict.
 *
 * The client picks their own permit letter in a filter (it is their view of
 * the board, chosen by them). For each listing the board then shows what
 * USUALLY applies to that kind of place with that letter, and always the same
 * sentence after it: check with your team before you start. The product never
 * says whether a person may work: it cannot know the details (arrival date,
 * decisions, programme conditions), and a wrong "yes" would cost the person,
 * not us.
 *
 * ## The facts this encodes (Canton Zurich / SEM, checked 2026-12-07)
 *
 * - B, F (incl. refugee variants) and S: any paid work, apprenticeship or
 *   internship; the employer files a NOTIFICATION (Meldeverfahren) before work
 *   starts. Self-employment allowed.
 * - N (asylum seeker): no paid work in the first 3 months (6 after a negative
 *   first-instance decision); afterwards only with a PERMIT the employer
 *   applies for — Inländervorrang applies, there is no right to it. An
 *   apprenticeship is possible if a long stay is likely; internships only
 *   exceptionally (young people, at most 6 months). Volunteering in Zurich
 *   generally needs a permit and is capped at 6 hours a week. Occupation
 *   programmes (Beschäftigungsprogramme, non-profit) need NO permit. Trial
 *   work up to half a day is permit-free.
 * - C: no restrictions.
 *
 * Sources: OFFICIAL_PERMIT_SOURCES below. Unpaid work and permit N depend on
 * the canton, so those labels appear only in a region whose rules were read
 * (`regions/`); elsewhere the board says «ask your team».
 *
 * ## Rules held here
 *
 * - Input is the LISTING (kind, hours, permit route, programme) and the letter
 *   the reader chose. Never a stored fact about the person — this module does
 *   not import one, and the prefill from a client's own ClientPermit happens in
 *   the page, for their own view only.
 * - "Not sure" is a real answer: everything shows, each with the check-first
 *   notice.
 * - Where the listing's own route is stricter than the default for a letter
 *   (the coach chose «Bewilligung erforderlich»), the stricter one is shown.
 */

import { isWorkKind } from './opportunities'
import { BRAND } from './brand'
import { PROGRAMMES_NOT_FOR_N, readProgramme } from './programmes'
import { REGION, type Region } from './regions'
import type { PermitSource } from './regions/types'

/** The permit letters a rule of thumb exists for. */
export const CLIENT_PERMIT_LETTERS = ['N', 'F', 'B', 'S', 'C'] as const
export type ClientPermitLetter = (typeof CLIENT_PERMIT_LETTERS)[number]

/**
 * A client's OWN permit fact (ClientPermit.type) as a board letter, or null.
 * `OTHER` and `UNSPECIFIED` give no letter.
 */
export function permitLetterFromClientPermit(
  type: string | null | undefined,
): ClientPermitLetter | null {
  return CLIENT_PERMIT_LETTERS.find((letter) => letter === type) ?? null
}

/** Volunteering with N: permit needed, at most this many hours a week. */
export const N_VOLUNTEERING_MAX_HOURS = 6

/**
 * What the board says, per listing and letter. Each is one sentence in the
 * dictionaries, always followed by `CHECK_FIRST_NOTICE`.
 */
export const ELIGIBILITY_LABELS = [
  'NO_RESTRICTION',
  'NOTIFICATION',
  'LISTING_SAYS_PERMIT',
  'PERMIT_POSSIBLE',
  'N_APPRENTICESHIP',
  'N_INTERNSHIP',
  'N_VOLUNTEERING',
  'NO_PERMIT',
  'USUALLY_NOT_POSSIBLE',
  'CHECK_FIRST',
] as const
export type EligibilityLabelId = (typeof ELIGIBILITY_LABELS)[number]

/** How the label is coloured: a hint about effort, never a judgement. */
export const ELIGIBILITY_TONE: Record<EligibilityLabelId, 'open' | 'steps' | 'unlikely' | 'ask'> = {
  NO_RESTRICTION: 'open',
  NOTIFICATION: 'open',
  NO_PERMIT: 'open',
  LISTING_SAYS_PERMIT: 'steps',
  PERMIT_POSSIBLE: 'steps',
  N_APPRENTICESHIP: 'steps',
  N_INTERNSHIP: 'steps',
  N_VOLUNTEERING: 'steps',
  USUALLY_NOT_POSSIBLE: 'unlikely',
  CHECK_FIRST: 'ask',
}

export const ELIGIBILITY_TONE_CHIPS: Record<(typeof ELIGIBILITY_TONE)[EligibilityLabelId], string> =
  {
    open: 'chip-success',
    steps: 'chip-info',
    unlikely: 'chip-warning',
    ask: 'chip-neutral',
  }

/** The official pages every label links to. */
export const OFFICIAL_PERMIT_SOURCES: readonly PermitSource[] = [
  ...REGION.permitSources,
  ...(BRAND.programmePage
    ? [{ id: 'programme', href: BRAND.programmePage, labelKey: 'board.sourceAozGep' } as const]
    : []),
]

/** What of a listing the label reads. Nothing about a person. */
export interface EligibilityListing {
  kind: string
  hoursPerWeek: number | null
  permitRequirement: string
  programme?: string | null
}

/**
 * The label for one listing and one chosen letter (null = nobody chose).
 * Pure; the dictionaries hold the words.
 */
export function eligibilityLabel(
  listing: EligibilityListing,
  letter: ClientPermitLetter | null,
  region: Pick<Region, 'permitRulesChecked'> = REGION,
): EligibilityLabelId {
  // Where nobody has read the canton's rules, only what holds in all of
  // Switzerland is said: paid work with any letter but N.
  if (!region.permitRulesChecked && (letter === null || letter === 'N' || !isPaid(listing.kind))) {
    return 'CHECK_FIRST'
  }
  if (letter === null) {
    // An occupation programme needs no permit for anyone — that much is true
    // whatever the letter, unless the programme itself is closed to some.
    if (listing.kind === 'OCCUPATION_PROGRAMME' && !closedToN(listing)) return 'NO_PERMIT'
    return 'CHECK_FIRST'
  }

  if (listing.kind === 'OCCUPATION_PROGRAMME') {
    return letter === 'N' && closedToN(listing) ? 'USUALLY_NOT_POSSIBLE' : 'NO_PERMIT'
  }

  if (isWorkKind(listing.kind)) {
    if (letter === 'C') return 'NO_RESTRICTION'
    if (letter === 'N') {
      if (listing.kind === 'APPRENTICESHIP') return 'N_APPRENTICESHIP'
      if (listing.kind === 'INTERNSHIP') return 'N_INTERNSHIP'
      return 'PERMIT_POSSIBLE'
    }
    // B, F, S: the law says notification. If the coach stated a stricter
    // route for this place, the board says what the place says.
    return listing.permitRequirement === 'PERMIT_REQUIRED' ? 'LISTING_SAYS_PERMIT' : 'NOTIFICATION'
  }

  // Unpaid: volunteering and community service.
  if (letter === 'N') {
    if (listing.hoursPerWeek !== null && listing.hoursPerWeek > N_VOLUNTEERING_MAX_HOURS) {
      return 'USUALLY_NOT_POSSIBLE'
    }
    return 'N_VOLUNTEERING'
  }
  return 'NO_PERMIT'
}

/** Work under the notification procedure: a kind of work that is not a programme. */
const isPaid = (kind: string) => isWorkKind(kind) && kind !== 'OCCUPATION_PROGRAMME'

function closedToN(listing: EligibilityListing): boolean {
  const programme = readProgramme(listing.programme)
  return programme !== null && PROGRAMMES_NOT_FOR_N.has(programme)
}

/**
 * Hidden by default once a letter is chosen — the reader can show them with
 * one tap, and the count of hidden places is always on the page. Filtering is
 * the reader's own choice of view; it is never applied for them by anyone else.
 */
export function hiddenByDefault(label: EligibilityLabelId): boolean {
  return label === 'USUALLY_NOT_POSSIBLE'
}
