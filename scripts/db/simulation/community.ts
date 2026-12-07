/**
 * S4 simulation hook: tandem volunteers, tandem requests and tandems in every
 * state, for SIMULATED residents only.
 *
 * Directory entries and activities stay REAL and are never simulated: a client
 * could otherwise call an invented dentist or travel to an invented course.
 * Simulated volunteers get no login account (no `userId`): they exist to fill
 * the coordination page and the client's proposals, not to sign in.
 *
 * Row building is pure and tested in src/lib/tandem/__tests__/simulation.test.ts;
 * this file only writes.
 */
import { createId } from '@paralleldrive/cuid2'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { tandem, tandemMeeting, tandemRequest, tandemVolunteer } from '@/lib/db'
import {
  buildSimulatedRequests,
  buildSimulatedTandems,
  buildSimulatedVolunteers,
  seededRng,
} from '@/lib/tandem/simulation'

export interface SimulationContext {
  db: NodePgDatabase<any>
  residents: { id: string }[]
  users: { id: string; role: string }[]
}

export async function simulateCommunity(
  ctx: SimulationContext,
  options: { seed?: number; volunteers?: number; now?: Date } = {},
): Promise<{ volunteers: number; requests: number; tandems: number }> {
  const rng = seededRng(options.seed ?? 4)
  const now = options.now ?? new Date()
  const coordinator = ctx.users.find((u) => u.role === 'FREIWILLIGENARBEIT') ?? ctx.users[0]

  const volunteers = buildSimulatedVolunteers(options.volunteers ?? 8, rng, createId, now)
  const requests = buildSimulatedRequests(ctx.residents, rng, createId)
  const built = buildSimulatedTandems(requests, volunteers, rng, createId, now)

  if (volunteers.length) {
    await ctx.db.insert(tandemVolunteer).values(
      volunteers.map((v) => ({
        ...v,
        vettedByUserId: v.checksDone.length && coordinator ? coordinator.id : null,
        vettedAt: v.checksDone.length ? now : null,
      })),
    )
  }
  if (built.requests.length) await ctx.db.insert(tandemRequest).values(built.requests)
  if (built.tandems.length) {
    await ctx.db
      .insert(tandem)
      .values(built.tandems.map((t) => ({ ...t, proposedByUserId: coordinator?.id ?? null })))
  }
  if (built.meetings.length) await ctx.db.insert(tandemMeeting).values(built.meetings)

  return {
    volunteers: volunteers.length,
    requests: built.requests.length,
    tandems: built.tandems.length,
  }
}
