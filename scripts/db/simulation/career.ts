/**
 * Simulation hook (stream S2): invented career profiles for SIMULATED
 * residents only. The rows are built by the pure, tested
 * `buildSimulatedCareerProfiles`; this file only writes them.
 *
 * `ctx.residents` must contain simulated residents and nothing else — the
 * caller selects them. Nothing here reads or touches any other resident:
 * every insert is keyed by an id from that list, and an existing profile is
 * left alone rather than overwritten.
 */

import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { careerProfile } from '@/lib/db/schema'
import { buildSimulatedCareerProfiles, type SimulatedResident } from '@/lib/career/simulate'

export interface CareerSimulationContext {
  // Any drizzle database (or transaction) that can insert into CareerProfile.
  db: Pick<NodePgDatabase<Record<string, unknown>>, 'insert'>
  residents: SimulatedResident[]
}

export async function simulateCareer(ctx: CareerSimulationContext): Promise<{ inserted: number }> {
  const rows = buildSimulatedCareerProfiles(ctx.residents)
  if (rows.length === 0) return { inserted: 0 }
  const inserted = await ctx.db
    .insert(careerProfile)
    .values(rows)
    .onConflictDoNothing({ target: careerProfile.residentId })
    .returning({ residentId: careerProfile.residentId })
  return { inserted: inserted.length }
}
