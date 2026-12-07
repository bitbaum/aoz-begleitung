import { eq } from 'drizzle-orm'
import { careerProfile, db } from '@/lib/db'
import {
  DEFAULT_CAREER_SUPPORT_LEVEL,
  isCareerSupportLevel,
  type CareerSupportLevelId,
} from '@/lib/config/career'

/**
 * The help a client asked for with the job search.
 *
 * Chosen by the client and changeable at any time; not a ranking. A client
 * who never chose gets today's model — the coach proposes places
 * (`WITH_A_COACH`). Not gated by the consent setting: it is the client's
 * instruction to the people helping them. @see lib/career/access.ts
 *
 * The signature is a contract with the applications stream (S1).
 */
export async function getSupportLevel(
  residentId: string,
): Promise<'ON_MY_OWN' | 'WITH_A_CHECK' | 'WITH_A_COACH'> {
  const row = await db.query.careerProfile.findFirst({
    where: eq(careerProfile.residentId, residentId),
    columns: { supportLevel: true },
  })
  return supportLevelOf(row ?? null)
}

/** Pure half of `getSupportLevel`: a row, or none, to the level. */
export function supportLevelOf(row: { supportLevel: unknown } | null): CareerSupportLevelId {
  return row && isCareerSupportLevel(row.supportLevel)
    ? row.supportLevel
    : DEFAULT_CAREER_SUPPORT_LEVEL
}
