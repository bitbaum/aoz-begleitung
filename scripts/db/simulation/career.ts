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

import { and, eq, inArray } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { careerProfile, resident } from '@/lib/db/schema'
import { buildSimulatedCareerProfiles, type SimulatedResident } from '@/lib/career/simulate'
import type { SimulationContext, SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

export interface CareerSimulationContext {
  // Any drizzle database (or transaction) that can insert into CareerProfile.
  db: Pick<NodePgDatabase<Record<string, unknown>>, 'insert'>
  residents: SimulatedResident[]
}

export async function simulateCareer(ctx: CareerSimulationContext): Promise<{ inserted: number }> {
  const rows = buildSimulatedCareerProfiles(ctx.residents)
  if (rows.length === 0) return { inserted: 0 }
  // Refreshed like the rest of the invented world: only simulated people get here.
  for (const row of rows)
    await ctx.db
      .insert(careerProfile)
      .values(row)
      .onConflictDoUpdate({ target: careerProfile.residentId, set: row })
  return { inserted: rows.length }
}

/**
 * Registry entry: reads the simulated residents the world wrote (name and
 * languages, which the shared context does not carry) in the world's own
 * order, so the archetypes land on the same people every run.
 */
export async function simulateCareerInWorld(ctx: SimulationContext): Promise<{ inserted: number }> {
  if (ctx.residentIds.length === 0) return { inserted: 0 }
  const rows = await ctx.db
    .select({
      id: resident.id,
      code: resident.code,
      displayName: resident.displayName,
      languages: resident.languages,
    })
    .from(resident)
    .where(and(eq(resident.isSimulated, true), inArray(resident.id, ctx.residentIds)))
  const order = new Map(ctx.residentIds.map((id, index) => [id, index]))
  rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!)
  const residents: SimulatedResident[] = rows.map((row) => ({
    id: row.id,
    displayName: row.displayName ?? row.code,
    languages: row.languages,
  }))
  return simulateCareer({ db: ctx.db, residents })
}

/** `--reset` for S2. CareerProfile cascades from the resident; explicit for clarity. */
export function careerResetSteps(db: SimulationDb): ResetStep[] {
  const sim = simulatedParents(db)
  return [
    {
      label: 'career profiles',
      query: db.delete(careerProfile).where(inArray(careerProfile.residentId, sim.residents)),
    },
  ]
}
