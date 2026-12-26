/**
 * The simulated marketplace: varied, deterministic, money rule intact, and
 * written only for simulated residents; its reset reaches simulated rows only.
 */
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schemaTables from '@/lib/db/schema'
import * as schemaRelations from '@/lib/db/relations'
import { MARKETPLACE_KINDS, MARKETPLACE_KIND_VALUES } from '@/lib/config/marketplace'
import { sniffImageType } from '@/lib/marketplace/photos'
import {
  createRng,
  SIMULATION_SEED,
  type SimulatedUnitRef,
  type SimulationDb,
} from '../../../../scripts/db/simulation/context'
import { SIMULATION_MODULES, SIMULATION_RESET_HOOKS } from '../../../../scripts/db/simulation'
import {
  buildMarketplaceRows,
  MARKETPLACE_TEMPLATES,
  drawing,
  resetMarketplaceSimulation,
} from '../../../../scripts/db/simulation/marketplace'

const now = new Date('2026-12-08T10:00:00Z')
const units: SimulatedUnitRef[] = Array.from({ length: 6 }, (_, u) => ({
  id: `sim-unit-${u}`,
  key: `SIM-ZH-A0${u}`,
  code: `Birkenweg Whg. ${u}`,
  buildingKey: u < 3 ? 'SIM-A' : 'SIM-B',
  residentIds: [`sim-res-${u}-0`, `sim-res-${u}-1`],
  placementIds: [],
}))
const simResidents = new Set(units.flatMap((unit) => unit.residentIds))
const rows = buildMarketplaceRows(createRng(SIMULATION_SEED), now, units)

describe('the simulated board', () => {
  it('is the same on every run', () => {
    expect(buildMarketplaceRows(createRng(SIMULATION_SEED), now, units)).toEqual(rows)
  })

  it('writes only for the simulated residents and flats it was given', () => {
    for (const post of rows.posts) {
      expect(simResidents.has(post.postedById)).toBe(true)
      if (post.claimedById) expect(simResidents.has(post.claimedById)).toBe(true)
      expect(units.map((unit) => unit.id)).toContain(post.housingUnitId)
      expect(post.id).toMatch(/^sim-mp-/)
    }
  })

  it('covers every kind, every status, a few sales with prices', () => {
    expect(new Set(rows.posts.map((post) => post.kind))).toEqual(new Set(MARKETPLACE_KIND_VALUES))
    expect(new Set(rows.posts.map((post) => post.status))).toEqual(
      new Set(['OPEN', 'CLAIMED', 'CLOSED']),
    )
    expect(rows.posts.filter((post) => post.priceChf != null).length).toBeGreaterThan(0)
  })

  it('never prices anything but a sale', () => {
    for (const post of rows.posts) {
      if (post.priceChf != null) expect(MARKETPLACE_KINDS[post.kind].priced).toBe(true)
    }
  })

  it('gives some posts photos — real PNGs — and leaves others without', () => {
    expect(rows.photos.length).toBeGreaterThan(0)
    expect(new Set(rows.photos.map((photo) => photo.postId)).size).toBeLessThan(rows.posts.length)
    for (const photo of rows.photos) {
      expect(sniffImageType(new Uint8Array(photo.data))).toBe('image/png')
    }
    for (const { photo } of MARKETPLACE_TEMPLATES) {
      if (photo) expect(sniffImageType(new Uint8Array(drawing(photo)))).toBe('image/png')
    }
  })

  it('writes nothing when nobody is placed', () => {
    expect(buildMarketplaceRows(createRng(1), now, [])).toEqual({ posts: [], photos: [] })
  })

  it('is registered with a reset hook', () => {
    expect(SIMULATION_MODULES.map((module) => module.name)).toContain('marketplace')
    expect(SIMULATION_RESET_HOOKS.map((hook) => hook.name)).toContain('marketplace')
  })
})

describe('its reset', () => {
  it('deletes only through isSimulated = true', async () => {
    const statements: { sql: string; params: unknown[] }[] = []
    const mockDb = drizzle.mock({ schema: { ...schemaTables, ...schemaRelations } })
    const recording = new Proxy(mockDb, {
      get(target, prop) {
        if (prop !== 'delete') return Reflect.get(target, prop)
        return (table: Parameters<typeof target.delete>[0]) => ({
          where: async (where: Parameters<ReturnType<typeof target.delete>['where']>[0]) => {
            statements.push(target.delete(table).where(where).toSQL())
          },
        })
      },
    }) as unknown as SimulationDb

    await resetMarketplaceSimulation(recording)

    expect(statements).toHaveLength(2)
    for (const statement of statements) {
      expect(statement.sql).toContain('"isSimulated" = $')
      expect(statement.params).toContain(true)
      expect(statement.params).not.toContain(false)
    }
  })
})
