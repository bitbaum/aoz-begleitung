/**
 * Seed (or remove) the SIMULATED WORLD: invented flats and people in Zurich
 * and the demo personas `/demo` signs in as, all flagged `isSimulated = true`.
 *
 * Usage:
 *   pnpm db:seed:simulation            → prints what it would do, exits 1
 *   pnpm db:seed:simulation --yes      → insert/update the simulated world
 *   pnpm db:seed:simulation --reset --yes
 *                                      → delete ONLY simulated rows (FK-safe)
 *
 * Why it is safe on the live database:
 * - it writes only rows with `isSimulated = true`, or children of them;
 * - before writing it checks that no code it would use belongs to a real row,
 *   and aborts before writing anything if one does;
 * - every reset step reaches `isSimulated = true` in its WHERE;
 * - simulated people get no account and no email address, so they can never
 *   be mailed; personas sign in only through /demo.
 *
 * Every pilot KPI excludes simulated rows (`lib/analytics/real-data.ts`).
 * Deterministic (SIMULATION_SEED): a second run adds nothing, it moves the
 * dates to today and puts back what demo visitors changed in the shown rows.
 */
import { db } from '@/lib/db'
import { DEMO_PERSONAS } from '@/lib/simulation/personas'
import {
  createRng,
  daysFrom,
  parseSimulationArgs,
  SIMULATION_SEED,
  type SimulationContext,
} from './simulation/context'
import {
  assertNoRealCollisions,
  seedablePersonas,
  SIMULATED_COLLEAGUES,
  writeFoundation,
} from './simulation/core'
import { SIMULATION_MODULES, SIMULATION_RESET_HOOKS } from './simulation'
import { plannedVolunteerKeys } from './simulation/community'
import { resetSimulation } from './simulation/reset'
import { planWorld } from './simulation/world'

const log = (message: string) => console.log(`[simulation] ${message}`)

async function seed(): Promise<void> {
  const rng = createRng(SIMULATION_SEED)
  // SIMULATION_AGE_DAYS=30 writes the world as it was a month ago: the browser
  // test then seeds again and expects a demo of today.
  const now = daysFrom(new Date(), -(Number(process.env.SIMULATION_AGE_DAYS) || 0))
  const plan = planWorld(rng)
  const { seedable, skipped } = seedablePersonas()
  for (const persona of skipped) {
    log(`persona «${persona.label}» skipped: role ${persona.role} not in this database yet`)
  }

  await assertNoRealCollisions(
    db,
    plan,
    [...seedable, ...SIMULATED_COLLEAGUES],
    plannedVolunteerKeys(),
  )

  const foundation = await db.transaction(async (tx) =>
    writeFoundation(tx as unknown as typeof db, rng, plan, seedable, now),
  )
  log(
    `${plan.units.length} flats, ${plan.residents.length} people, ` +
      `${plan.placements.length} placements, ${seedable.length} staff personas, ${SIMULATED_COLLEAGUES.length} colleagues`,
  )

  const ctx: SimulationContext = {
    db,
    rng,
    now,
    units: plan.units.map((unit) => {
      const placements = plan.placements.filter((row) => row.unitId === unit.id)
      return {
        id: unit.id,
        key: unit.key,
        code: unit.code,
        buildingKey: unit.buildingKey,
        residentIds: placements.map((row) => row.residentId),
        placementIds: placements.map((row) => row.id),
      }
    }),
    residentIds: plan.residents.map((person) => person.id),
    placementByResident: foundation.placementByResident,
    staffByPersona: foundation.staffByPersona,
    clientPersonaResidentId: plan.residents.find((person) => person.persona)?.id ?? null,
    log,
  }
  for (const simulation of SIMULATION_MODULES) {
    log(`module ${simulation.name}`)
    await simulation.run(ctx)
  }
  log(`done. Personas: ${DEMO_PERSONAS.map((p) => p.key).join(', ')} (open /demo to sign in)`)
}

async function main(): Promise<void> {
  const command = parseSimulationArgs(process.argv.slice(2))
  if (command.kind === 'refuse') {
    console.error(`[simulation] Refusing: ${command.reason}.`)
    console.error('[simulation] Usage: pnpm db:seed:simulation --yes  |  --reset --yes')
    process.exit(1)
  }
  if (command.kind === 'reset') {
    await resetSimulation(db, SIMULATION_RESET_HOOKS, log)
    log('simulated world removed; real rows untouched')
  } else {
    await seed()
  }
  process.exit(0)
}

main().catch((error) => {
  console.error('[simulation] failed:', error instanceof Error ? error.message : error)
  process.exit(1)
})
