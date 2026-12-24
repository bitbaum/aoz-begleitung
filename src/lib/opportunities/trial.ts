/**
 * The trial check-in (strategy §3.12, B7) — pure rules, no I/O.
 *
 * After the first one or two days of a started placement the client (and the
 * host, through a partner link) answer three questions about the LISTING: did
 * the work match the description? continue? is anything in the listing wrong?
 * It is never a rating of the person, and ending a trial is a valid outcome
 * with a reason that says so.
 */

import { BRAND } from '@/lib/config/brand'
import type { ApplicationStageId } from '@/lib/config/opportunities'
import { calendarDaysSince } from '@/lib/utils/formatting'

/** Offered from the day after the start… */
export const TRIAL_CHECK_IN_AFTER_DAYS = 1
/** …for two weeks. After that it is not a check-in about a trial any more. */
export const TRIAL_CHECK_IN_WINDOW_DAYS = 14

export const TRIAL_MATCH_ANSWERS = ['YES', 'PARTLY', 'NO'] as const
export type TrialMatchAnswer = (typeof TRIAL_MATCH_ANSWERS)[number]
export const TRIAL_CONTINUE_ANSWERS = ['YES', 'NO', 'UNSURE'] as const
export type TrialContinueAnswer = (typeof TRIAL_CONTINUE_ANSWERS)[number]
export const TRIAL_RESPONDENTS = ['CLIENT', 'HOST'] as const
export type TrialRespondentId = (typeof TRIAL_RESPONDENTS)[number]

/**
 * Why an engagement ended. Both are about the place or the circumstances:
 * there is deliberately no reason that names the person as the cause
 * ("gave up", "not suitable") — "no verdicts about people".
 */
export const TRIAL_END_REASONS = ['DIFFERED_FROM_DESCRIPTION', 'OTHER'] as const
export type TrialEndReason = (typeof TRIAL_END_REASONS)[number]

export const TRIAL_END_REASON_LABELS: Record<TrialEndReason, string> = {
  DIFFERED_FROM_DESCRIPTION: 'Die Arbeit entsprach nicht der Beschreibung',
  OTHER: 'Anderer Grund',
}

export function parseEndReason(value: unknown): TrialEndReason | null {
  return typeof value === 'string' && (TRIAL_END_REASONS as readonly string[]).includes(value)
    ? (value as TrialEndReason)
    : null
}

/**
 * Whether this person should see the check-in now: started, a day or more
 * ago, within the window, and not answered yet.
 */
export function trialCheckInDue(
  application: { stage: ApplicationStageId; stageChangedAt: Date },
  alreadyAnswered: boolean,
  now: Date = new Date(),
): boolean {
  if (application.stage !== 'STARTED' || alreadyAnswered) return false
  const days = calendarDaysSince(application.stageChangedAt, now)
  return days >= TRIAL_CHECK_IN_AFTER_DAYS && days <= TRIAL_CHECK_IN_WINDOW_DAYS
}

/**
 * A check-in that says the listing is wrong — explicitly, or by saying the
 * work did not match — raises a correction the coach confirms. "Partly" alone
 * does not: that is the normal texture of a first day.
 */
export function needsCorrection(answer: {
  matchesDescription: TrialMatchAnswer
  listingWrong: boolean
}): boolean {
  return answer.listingWrong || answer.matchesDescription === 'NO'
}

/** The text of the correction: the respondent's words, or a neutral note. */
export function correctionText(
  respondent: TrialRespondentId,
  note: string | null | undefined,
): string {
  const who = respondent === 'HOST' ? 'Einsatzort' : BRAND.clientTerm
  const said = note?.trim()
  return said
    ? `${who} (Check-in): ${said}`
    : `${who} (Check-in): Die Arbeit entsprach nicht der Beschreibung.`
}
