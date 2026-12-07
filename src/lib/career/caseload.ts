import { inArray } from 'drizzle-orm'
import { careerProfile, db } from '@/lib/db'
import { readCareerProfile } from '@/lib/config/career'
import type { JobCareerByResident, JobCareerInput } from '@/lib/jobcoach/queue'

/**
 * Career facts for a coach's caseload, as the job queue reads them.
 * Pure half: `careerInputFor`, so the consent rule is a test.
 */
export async function careersForCaseload(residentIds: string[]): Promise<JobCareerByResident> {
  if (residentIds.length === 0) return new Map()
  const rows = await db.query.careerProfile.findMany({
    where: inArray(careerProfile.residentId, residentIds),
    columns: { residentId: true, supportLevel: true, goalTasks: true, shareWithCoaches: true },
  })
  return new Map(rows.map((row) => [row.residentId, careerInputFor(row)]))
}

/**
 * The support level always; the goals only when the client shared their
 * profile. A withheld goal is not evidence the queue may act on.
 */
export function careerInputFor(row: Record<string, unknown>): JobCareerInput {
  const profile = readCareerProfile(row)
  return {
    supportLevel: profile.supportLevel,
    goalTasks: profile.shareWithCoaches ? profile.goalTasks : [],
  }
}
