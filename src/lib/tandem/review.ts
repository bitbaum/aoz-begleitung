/**
 * "How is it going?": each side is asked once per review date and answers with
 * one tap. When both have answered, the next date is set. Pure.
 */
import { TANDEM_NEXT_REVIEW_WEEKS, type TandemCheckInAnswer } from '@/lib/config/tandem'
import { addWeeks, isoDay, type TandemPartyId } from './lifecycle'

export interface CheckIn {
  party: TandemPartyId
  answer: TandemCheckInAnswer
  createdAt: Date
}

function answered(checkIns: readonly CheckIn[], party: TandemPartyId, reviewOn: string): boolean {
  return checkIns.some((row) => row.party === party && isoDay(row.createdAt) >= reviewOn)
}

/** Is it this side's turn to say how it is going? */
export function checkInDue(
  tandem: { reviewOn: string | null },
  checkIns: readonly CheckIn[],
  party: TandemPartyId,
  now: Date,
): boolean {
  if (!tandem.reviewOn || tandem.reviewOn > isoDay(now)) return false
  return !answered(checkIns, party, tandem.reviewOn)
}

/** The next review date once both have answered this one, else null. */
export function nextReview(
  tandem: { reviewOn: string | null },
  checkIns: readonly CheckIn[],
  now: Date,
): string | null {
  const { reviewOn } = tandem
  if (!reviewOn || reviewOn > isoDay(now)) return null
  const both = answered(checkIns, 'CLIENT', reviewOn) && answered(checkIns, 'VOLUNTEER', reviewOn)
  return both ? addWeeks(isoDay(now), TANDEM_NEXT_REVIEW_WEEKS) : null
}
