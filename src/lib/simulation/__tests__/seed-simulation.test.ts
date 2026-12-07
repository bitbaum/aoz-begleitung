/**
 * The simulated world's seed: deterministic, refuses without --yes, and its
 * reset can only ever reach rows flagged `isSimulated = true`.
 */
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schemaTables from '@/lib/db/schema'
import * as schemaRelations from '@/lib/db/relations'
import { DEMO_PERSONAS, personaCode } from '@/lib/simulation/personas'
import {
  createRng,
  parseSimulationArgs,
  SIMULATION_SEED,
  type SimulationDb,
} from '../../../../scripts/db/simulation/context'
import { seedablePersonas } from '../../../../scripts/db/simulation/core'
import { SIMULATION_MODULES, SIMULATION_RESET_HOOKS } from '../../../../scripts/db/simulation'
import { resetSteps } from '../../../../scripts/db/simulation/reset'
import { ORIGINS, planWorld, SIMULATED_BUILDINGS } from '../../../../scripts/db/simulation/world'

const mockDb = drizzle.mock({
  schema: { ...schemaTables, ...schemaRelations },
}) as unknown as SimulationDb

describe('the CLI refuses unless told --yes', () => {
  it.each([[[]], [['--reset']], [['--dry-run', '--yes']]])('refuses %j', (argv) => {
    expect(parseSimulationArgs(argv).kind).toBe('refuse')
  })

  it('seeds with --yes and resets only with --reset --yes', () => {
    expect(parseSimulationArgs(['--yes'])).toEqual({ kind: 'seed' })
    expect(parseSimulationArgs(['--reset', '--yes'])).toEqual({ kind: 'reset' })
  })
})

describe('the world plan', () => {
  const plan = planWorld(createRng(SIMULATION_SEED))

  it('is the same world on every run (idempotent ids and codes)', () => {
    const again = planWorld(createRng(SIMULATION_SEED))
    expect(again).toEqual(plan)
    expect(planWorld(createRng(SIMULATION_SEED + 1))).not.toEqual(plan)
  })

  it('has five buildings, ~30 flats and ~120 people with unique codes', () => {
    expect(new Set(plan.units.map((u) => u.buildingCode)).size).toBe(SIMULATED_BUILDINGS.length)
    expect(plan.units).toHaveLength(30)
    expect(plan.residents).toHaveLength(120)
    expect(new Set(plan.residents.map((r) => r.code)).size).toBe(120)
    expect(new Set(plan.residents.map((r) => r.id)).size).toBe(120)
    expect(new Set(plan.units.map((u) => u.code)).size).toBe(30)
  })

  it('uses only simulated codes, never a shape a real flat or client has', () => {
    for (const unit of plan.units) expect(unit.code).toMatch(/^SIM-ZH-[A-E]\d{2}$/)
    for (const person of plan.residents) expect(person.code).toMatch(/^KL-SIM/)
  })

  it('draws people from the whole origin mix', () => {
    const countries = new Set(plan.residents.map((r) => r.country))
    for (const origin of ['Eritrea', 'Afghanistan', 'Syrien', 'Ukraine', 'Türkei']) {
      expect(countries).toContain(origin)
    }
    expect(countries.size).toBeGreaterThanOrEqual(ORIGINS.length - 2)
  })

  it('places each person at most once, one person per bed, and leaves beds free', () => {
    const residents = plan.placements.map((p) => p.residentId)
    const spots = plan.placements.map((p) => p.spotId)
    expect(new Set(residents).size).toBe(residents.length)
    expect(new Set(spots).size).toBe(spots.length)
    const beds = plan.units.reduce((sum, unit) => sum + unit.beds, 0)
    expect(beds).toBeGreaterThan(plan.placements.length)
    expect(plan.placements.length).toBeLessThan(plan.residents.length)
  })

  it('makes the client persona a placed resident under its persona code', () => {
    const client = DEMO_PERSONAS.find((p) => p.side === 'resident')!
    const row = plan.residents.find((r) => r.persona === client.key)!
    expect(row.code).toBe(personaCode(client))
    expect(plan.placements.some((p) => p.residentId === row.id)).toBe(true)
  })
})

describe('personas', () => {
  it('skips roles the database does not know yet, seeds the rest', () => {
    const { seedable, skipped } = seedablePersonas(['BETREUUNG', 'JOBCOACH'])
    expect(seedable.map((p) => p.key)).toEqual(['admin', 'betreuung', 'jobcoach'])
    expect(skipped.map((p) => p.key)).toContain('inspektion')
    expect(skipped.map((p) => p.key)).toContain('tandem')
  })
})

describe('the registry', () => {
  it('runs the core module first and every module has a name and a function', () => {
    expect(SIMULATION_MODULES[0].name).toBe('core')
    for (const entry of SIMULATION_MODULES) {
      expect(typeof entry.name).toBe('string')
      expect(typeof entry.run).toBe('function')
    }
    expect(new Set(SIMULATION_MODULES.map((m) => m.name)).size).toBe(SIMULATION_MODULES.length)
    expect(Array.isArray(SIMULATION_RESET_HOOKS)).toBe(true)
  })
})

describe('--reset reaches simulated rows only', () => {
  const steps = resetSteps(mockDb)

  it('every step is guarded by isSimulated = true', () => {
    for (const step of steps) {
      const { sql, params } = step.query.toSQL()
      expect(sql, step.label).toContain('"isSimulated" = $')
      expect(params, step.label).toContain(true)
      expect(params, step.label).not.toContain(false)
    }
  })

  it('deletes children before parents', () => {
    const order = steps.map((step) => step.label)
    const before = (a: string, b: string) => expect(order.indexOf(a)).toBeLessThan(order.indexOf(b))
    before('task completions', 'household tasks')
    before('agreement parties', 'conflict agreements')
    before('conflict agreements', 'incidents')
    before('satisfaction check-ins', 'placements')
    before('placements', 'residents')
    before('placement spots', 'housing units')
    before('shared sign-in users of simulated identities', 'persona users')
    before('care assignments', 'persona users')
    expect(order.at(-1)).toBe('persona users')
  })

  it('removes shared sign-in users only by their namespaced simulated id', () => {
    const step = steps.find((s) => s.label === 'shared sign-in users of simulated identities')!
    const { sql } = step.query.toSQL()
    expect(sql).toContain(`'aoz-staff:' ||`)
    expect(sql).toContain(`'aoz-resident:' ||`)
  })
})
