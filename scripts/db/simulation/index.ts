/**
 * The simulated world's registry: which modules fill it, in order, and which
 * hooks clear other streams' rows on `--reset`.
 *
 * Each stream of the release owns one module that receives the same
 * SimulationContext (flats, people, placements, personas) and writes ONLY
 * rows hanging off those simulated ids, with deterministic ids and
 * `onConflictDoNothing` so re-runs change nothing. Streams that were written
 * against their own context are adapted here, without changing their rules.
 */
import { officeResetSteps, simulateOffice } from './office'
import { simulateAccompany } from './accompany'
import { DEMO_PERSONAS } from '@/lib/simulation/personas'
import { boardResetSteps, simulateBoard } from './board'
import { careerResetSteps, simulateCareerInWorld } from './career'
import { choresResetSteps, simulateChores } from './chores'
import { communityResetSteps, simulateCommunity } from './community'
import type {
  SimulationContext,
  SimulationDb,
  SimulationModule,
  SimulationResetHook,
} from './context'
import { simulateCore } from './core'
import { writeDemoDay } from '@/lib/simulation/demo-day'
import { dayResetSteps } from './day'
import { housingOpsResetSteps, simulateHousingOps } from './housing-ops'
import { platformResetSteps } from './platform'
import { runSteps, type ResetStep } from './reset'
import { resetMarketplaceSimulation, simulateMarketplace } from './marketplace'

export type {
  Rng,
  SimulatedUnitRef,
  SimulationContext,
  SimulationDb,
  SimulationModule,
  SimulationResetHook,
} from './context'

/** The seeded persona users as `{ id, role }`, the shape S3's builders take. */
export function personaUsers(ctx: Pick<SimulationContext, 'staffByPersona'>) {
  return DEMO_PERSONAS.flatMap((persona) => {
    const id = ctx.staffByPersona.get(persona.key)
    return id && persona.role ? [{ id, role: persona.role }] : []
  })
}

export const SIMULATION_MODULES: SimulationModule[] = [
  { name: 'core', run: simulateCore },
  {
    name: 'career',
    run: async (ctx) => {
      const { inserted } = await simulateCareerInWorld(ctx)
      ctx.log(`career: ${inserted} new career profiles`)
    },
  },
  {
    // After the profiles: people are placed where they want to work. Explicitly
    // simulated offers never enter the real board.
    name: 'board',
    run: async (ctx) => {
      const result = await simulateBoard(ctx)
      ctx.log(`board: ${result.written} rows — ${result.reason}`)
    },
  },
  {
    name: 'housing-ops',
    run: async (ctx) => {
      const result = await simulateHousingOps({
        db: ctx.db,
        units: ctx.units.map((unit) => ({ id: unit.id })),
        residents: ctx.residentIds.map((id) => ({ id })),
        users: personaUsers(ctx),
        now: ctx.now,
      })
      ctx.log(
        `housing-ops: ${result.inspections} inspections, ${result.findings} findings, ` +
          `${result.checklistTicks} move-in ticks`,
      )
    },
  },
  {
    name: 'community',
    run: async (ctx) => {
      const result = await simulateCommunity(ctx)
      ctx.log(
        `community: ${result.volunteers} volunteers, ${result.requests} requests, ` +
          `${result.tandems} tandems`,
      )
    },
  },
  { name: 'marketplace', run: simulateMarketplace },
  { name: 'office', run: simulateOffice },
  {
    name: 'accompany',
    run: async (ctx) => {
      const result = await simulateAccompany(ctx)
      ctx.log(`accompany: ${result.goals} goals, ${result.appointments} appointments`)
    },
  },
  {
    // Last but the chores: what the others wrote, brought to today.
    name: 'day',
    run: async (ctx) => {
      await writeDemoDay(ctx.db, ctx.now)
      ctx.log('day: visit, reports, survey and tandems of today')
    },
  },
  {
    // Standing tasks with fair turns: rhythms, rounds, one person away, one swap.
    name: 'chores',
    run: async (ctx) => {
      const result = await simulateChores(ctx)
      ctx.log(
        `chores: ${result.tasks} rhythms, ${result.rounds} past rounds, ` +
          `${result.pauses} away, ${result.swaps} swap`,
      )
    },
  },
]

/**
 * Each stream's reset steps, as drizzle queries so the test can render their
 * SQL and prove every one reaches `isSimulated = true`. Within a stream the
 * steps run children first; the streams are independent of each other.
 */
export const SIMULATION_STREAM_RESETS: {
  name: string
  steps: (db: SimulationDb) => ResetStep[]
}[] = [
  { name: 'board', steps: boardResetSteps },
  { name: 'career', steps: careerResetSteps },
  { name: 'housing-ops', steps: housingOpsResetSteps },
  { name: 'community', steps: communityResetSteps },
  { name: 'platform', steps: platformResetSteps },
  { name: 'chores', steps: choresResetSteps },
  { name: 'office', steps: officeResetSteps },
  { name: 'day', steps: dayResetSteps },
]

/**
 * Run BEFORE the core reset deletes residents, flats and persona users, for
 * every table another stream added that points at them — always through
 * `isSimulated = true`, never an id prefix alone.
 */
export const SIMULATION_RESET_HOOKS: SimulationResetHook[] = [
  ...SIMULATION_STREAM_RESETS.map((stream) => ({
    name: stream.name,
    run: (db: SimulationDb) => runSteps(stream.steps(db)),
  })),
  // S6 marketplace brings its own hook (posts, photos, reports of simulated residents).
  { name: 'marketplace', run: resetMarketplaceSimulation },
]
