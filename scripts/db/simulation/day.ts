/**
 * `--reset` for the demo's day (`src/lib/simulation/demo-day.ts`). Visits,
 * reports and tandems go with their flats and people; a survey belongs to its
 * author and would otherwise keep that invented colleague alive.
 */
import { eq, inArray } from 'drizzle-orm'
import { survey, user } from '@/lib/db'
import type { SimulationDb } from './context'
import type { ResetStep } from './reset'

export function dayResetSteps(db: SimulationDb): ResetStep[] {
  const authors = db.select({ id: user.id }).from(user).where(eq(user.isSimulated, true))
  return [
    {
      label: 'surveys of invented colleagues',
      query: db.delete(survey).where(inArray(survey.createdByUserId, authors)),
    },
  ]
}
