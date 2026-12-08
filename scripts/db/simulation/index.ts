/**
 * The simulated world's registry: which modules fill it, in order, and which
 * hooks clear other streams' rows on `--reset`.
 *
 * Each stream of the release owns one module that receives the same
 * SimulationContext (flats, people, placements, personas) and writes ONLY
 * rows hanging off those simulated ids, with deterministic ids and
 * `onConflictDoNothing` so re-runs change nothing.
 */
import { simulateCore } from './core'
import { resetMarketplaceSimulation, simulateMarketplace } from './marketplace'
import type { SimulationModule, SimulationResetHook } from './context'

export type {
  Rng,
  SimulatedUnitRef,
  SimulationContext,
  SimulationDb,
  SimulationModule,
  SimulationResetHook,
} from './context'

export const SIMULATION_MODULES: SimulationModule[] = [
  { name: 'core', run: simulateCore },
  // TODO(integrator): S-board — import { simulateBoard } from './board'
  //   then add: { name: 'board', run: simulateBoard },
  // TODO(integrator): S-career — import { simulateCareer } from './career'
  //   then add: { name: 'career', run: simulateCareer },
  // TODO(integrator): S-housing-ops — import { simulateHousingOps } from './housing-ops'
  //   then add: { name: 'housing-ops', run: simulateHousingOps },
  // TODO(integrator): S-community — import { simulateCommunity } from './community'
  //   then add: { name: 'community', run: simulateCommunity },
  // Each is `(ctx: SimulationContext) => Promise<void>`.
  { name: 'marketplace', run: simulateMarketplace },
]

/**
 * Run BEFORE the core reset deletes residents, flats and persona users, for
 * every table another stream added that points at them WITHOUT `onDelete:
 * 'cascade'` (a restrict FK would make the reset fail).
 *
 * Shape: `{ name: 'career', run: async (db) => { await db.delete(cvEntry)
 *   .where(inArray(cvEntry.residentId, db.select({ id: resident.id })
 *   .from(resident).where(eq(resident.isSimulated, true)))) } }`
 * — always through `isSimulated = true`, never an id prefix alone.
 */
export const SIMULATION_RESET_HOOKS: SimulationResetHook[] = [
  // TODO(integrator): { name: 'board', run: resetBoardSimulation },
  // TODO(integrator): { name: 'career', run: resetCareerSimulation },
  // TODO(integrator): { name: 'housing-ops', run: resetHousingOpsSimulation },
  // TODO(integrator): { name: 'community', run: resetCommunitySimulation },
  { name: 'marketplace', run: resetMarketplaceSimulation },
]
