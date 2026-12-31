/**
 * The simulated world's seed: deterministic, refuses without --yes, and its
 * reset can only ever reach rows flagged `isSimulated = true`.
 */
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schemaTables from '@/lib/db/schema'
import * as schemaRelations from '@/lib/db/relations'
import { NEEDS_ROOM } from '@/lib/simulation/guides'
import { DEMO_PERSONAS, personaCode } from '@/lib/simulation/personas'
import {
  createRng,
  parseSimulationArgs,
  SIMULATION_SEED,
  type SimulationDb,
} from '../../../../scripts/db/simulation/context'
import { seedablePersonas } from '../../../../scripts/db/simulation/core'
import {
  personaUsers,
  SIMULATION_MODULES,
  SIMULATION_RESET_HOOKS,
  SIMULATION_STREAM_RESETS,
} from '../../../../scripts/db/simulation'
import {
  planCommunity,
  planPairMessages,
  plannedVolunteerKeys,
} from '../../../../scripts/db/simulation/community'
import { inspectionIds } from '../../../../scripts/db/simulation/housing-ops'
import { buildSimulatedInspections } from '@/lib/housing-ops/simulation'
import { SIMULATED_EMAIL_DOMAIN } from '@/lib/tandem/simulation'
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

  it('leaves the person without a room whom the walkthrough finds one for', () => {
    expect(plan.residents.some(({ id }) => id === NEEDS_ROOM)).toBe(true)
    expect(plan.placements.some(({ residentId }) => residentId === NEEDS_ROOM)).toBe(false)
  })

  it('keeps its ids recognisable as invented, and names flats the way people do', () => {
    for (const unit of plan.units) {
      expect(unit.id).toMatch(/^sim-unit-SIM-ZH-[A-E]\d{2}$/)
      expect(unit.code).toMatch(/^\p{Lu}\p{Ll}+ Whg\. \d$/u)
    }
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

  it('seeds all nine personas against the real enum, INSPEKTION and TANDEM included', () => {
    expect(DEMO_PERSONAS).toHaveLength(9)
    const { seedable, skipped } = seedablePersonas()
    expect(skipped).toEqual([])
    expect(seedable).toHaveLength(8)
    expect(seedable.map((p) => p.key)).toEqual(expect.arrayContaining(['inspektion', 'tandem']))
    expect(DEMO_PERSONAS.filter((p) => p.side === 'resident')).toHaveLength(1)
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

  it('runs every stream module, in order', () => {
    expect(SIMULATION_MODULES.map((m) => m.name)).toEqual([
      'core',
      'career',
      'board',
      'housing-ops',
      'community',
      'marketplace',
      'office',
      'accompany',
      'day',
      'chores',
    ])
  })

  it('has a reset hook for every stream and the platform tables', () => {
    expect(SIMULATION_RESET_HOOKS.map((h) => h.name)).toEqual([
      'board',
      'career',
      'housing-ops',
      'community',
      'platform',
      'chores',
      'office',
      'day',
      'marketplace',
    ])
    for (const hook of SIMULATION_RESET_HOOKS) expect(typeof hook.run).toBe('function')
  })
})

describe('stream reset hooks reach simulated rows only', () => {
  const steps = SIMULATION_STREAM_RESETS.flatMap((stream) =>
    stream.steps(mockDb).map((step) => ({ ...step, stream: stream.name })),
  )
  const labels = steps.map((step) => step.label)

  it('every step is guarded by isSimulated = true', () => {
    expect(steps.length).toBeGreaterThan(10)
    for (const step of steps) {
      const { sql, params } = step.query.toSQL()
      expect(sql, step.label).toContain('"isSimulated" = $')
      expect(params, step.label).toContain(true)
      expect(params, step.label).not.toContain(false)
    }
  })

  it('covers every new table that points at a simulated parent', () => {
    for (const label of [
      'inspection findings',
      'inspections',
      'move-in checklist ticks',
      'career profiles',
      'tandem meetings',
      'tandems',
      'tandem requests',
      'tandem volunteers',
      'portal tour dismissals',
      'trial check-ins',
      'external applications',
      'client-found listing finders',
      'notification opt-outs',
      'notification deliveries',
      'resident documents',
      'chore rounds',
      'chore pauses',
      'chore change history',
    ]) {
      expect(labels, label).toContain(label)
    }
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('deletes children before parents', () => {
    const before = (a: string, b: string) =>
      expect(labels.indexOf(a), `${a} before ${b}`).toBeLessThan(labels.indexOf(b))
    before('inspection findings', 'inspections')
    before('tandem meetings', 'tandems')
    before('tandems', 'tandem requests')
    before('tandems', 'tandem volunteers')
    before('listing corrections raised by simulated check-ins', 'trial check-ins')
    before('trial check-ins', 'opportunity applications')
  })

  it('removes volunteers by their own flag, mail rows by subject kind', () => {
    const volunteers = steps.find((s) => s.label === 'tandem volunteers')!.query.toSQL()
    expect(volunteers.sql).toMatch(
      /delete from "TandemVolunteer" where "TandemVolunteer"\."isSimulated" = \$1/,
    )
    const optOuts = steps.find((s) => s.label === 'notification opt-outs')!.query.toSQL()
    expect(optOuts.params).toEqual(expect.arrayContaining(['staff', 'resident', true]))
  })

  it('deletes only explicitly simulated offers and preserves real references', () => {
    const listingSteps = steps.filter((step) =>
      step.query.toSQL().sql.startsWith('delete from "Opportunity" '),
    )
    expect(listingSteps).toHaveLength(1)
    const statement = listingSteps[0].query.toSQL()
    expect(statement.sql).toContain('"Opportunity"."isSimulated" =')
    expect(statement.sql).toContain('not in')
    expect(statement.sql).toContain('"Resident"."isSimulated" <>')
    expect(statement.params).toEqual([true, true])
  })
})

describe('the community module', () => {
  const plan = planWorld(createRng(SIMULATION_SEED))
  const client = plan.residents.find((r) => r.persona)!
  const now = new Date('2026-12-07T10:00:00Z')
  const input = {
    residentIds: plan.residents.map((r) => r.id),
    personaResidentId: client.id,
    personaResidentName: client.displayName,
    tandemPersonaUserId: 'sim-staff-tandem',
    now,
  }

  it('builds the same rows twice — deterministic ids and emails, so a re-run inserts nothing', () => {
    const first = planCommunity(input)
    const second = planCommunity(input)
    expect(second).toEqual(first)
    expect(
      planCommunity({ ...input, now: new Date('2027-01-01T00:00:00Z') }).volunteers.map((v) => [
        v.id,
        v.email,
      ]),
    ).toEqual(first.volunteers.map((v) => [v.id, v.email]))
    for (const rows of [first.volunteers, first.requests, first.tandems, first.meetings]) {
      expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length)
      for (const row of rows) expect(row.id).toMatch(/^sim-tandem/)
    }
  })

  it('gives the demo pair a conversation: both write, only the last word is unread', () => {
    const pair = { tandemId: 't', residentId: 'r', volunteerUserId: 'u' }
    const messages = planPairMessages(pair, now)
    expect(new Set(messages.map((m) => m.authorResidentId ?? m.authorUserId))).toEqual(
      new Set(['r', 'u']),
    )
    expect(messages.map((m) => m.createdAt.getTime())).toEqual(
      messages.map((m) => m.createdAt.getTime()).toSorted((a, b) => a - b),
    )
    expect(messages.filter((m) => !m.readAt)).toEqual([messages.at(-1)])
    const ids = messages.map((m) => m.id)
    for (const m of messages) if (m.replyToId) expect(ids).toContain(m.replyToId)
    expect(planPairMessages(null, now)).toEqual([])
  })

  it('marks every volunteer simulated, on the reserved domain, with unique emails', () => {
    const { volunteers } = planCommunity(input)
    expect(volunteers.every((v) => v.isSimulated === true)).toBe(true)
    expect(volunteers.every((v) => v.email.endsWith(`@${SIMULATED_EMAIL_DOMAIN}`))).toBe(true)
    expect(new Set(volunteers.map((v) => v.email)).size).toBe(volunteers.length)
  })

  it('the collision check knows exactly the ids and emails the module writes', () => {
    const { volunteers } = planCommunity(input)
    expect(plannedVolunteerKeys()).toEqual(volunteers.map((v) => ({ id: v.id, email: v.email })))
  })

  it('links the TANDEM persona to an ACTIVE volunteer with a running tandem', () => {
    const rows = planCommunity(input)
    const mine = rows.volunteers.find((v) => v.userId === 'sim-staff-tandem')!
    expect(mine.status).toBe('ACTIVE')
    const running = rows.tandems.filter((t) => t.volunteerId === mine.id && t.status === 'ACTIVE')
    expect(running).toHaveLength(1)
    expect(running[0].residentId).toBe(client.id)
    expect(running[0].clientAgreedAt && running[0].volunteerAgreedAt).toBeTruthy()
    expect(rows.meetings.some((m) => m.tandemId === running[0].id)).toBe(true)
    // One request per resident: the persona's client is not asked twice.
    const residents = rows.requests.map((r) => r.residentId)
    expect(new Set(residents).size).toBe(residents.length)
    // Every other volunteer has no account.
    expect(rows.volunteers.filter((v) => v.userId !== null)).toHaveLength(1)
  })

  it('skips the persona tandem when the TANDEM persona was not seeded', () => {
    const rows = planCommunity({ ...input, tandemPersonaUserId: null })
    expect(rows.volunteers.some((v) => v.userId)).toBe(false)
  })
})

describe('the housing-ops module in the simulated world', () => {
  const plan = planWorld(createRng(SIMULATION_SEED))
  const staffByPersona = new Map(
    DEMO_PERSONAS.filter((p) => p.side === 'staff').map((p) => [p.key, `sim-staff-${p.key}`]),
  )
  const users = personaUsers({ staffByPersona })
  const rows = buildSimulatedInspections({
    units: plan.units.map((u) => ({ id: u.id })),
    users,
    placements: [],
    now: new Date('2026-12-07T10:00:00Z'),
  })

  it('gives the INSPEKTION persona booked and done inspections, so /inspections/mine is not empty', () => {
    const mine = rows.filter((r) => r.values.inspectorId === 'sim-staff-inspektion')
    expect(mine.some((r) => r.values.status === 'SCHEDULED')).toBe(true)
    expect(mine.some((r) => r.values.status === 'DONE')).toBe(true)
  })

  it('numbers inspections deterministically and uniquely', () => {
    const ids = inspectionIds(rows)
    expect(new Set(ids).size).toBe(ids.length)
    expect(inspectionIds(rows)).toEqual(ids)
    for (const id of ids) expect(id).toMatch(/^sim-insp-/)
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
