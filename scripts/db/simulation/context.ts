/**
 * The simulated world's shared vocabulary: the context every simulation
 * module receives, the deterministic random source, and the CLI contract.
 *
 * Pure apart from the `db` type — nothing here touches a database, so the
 * rules are unit-tested (src/lib/simulation/__tests__/seed-simulation.test.ts).
 */
import type { db as appDb } from '@/lib/db'

export type SimulationDb = typeof appDb

/** A seeded random source. Same seed → same world, so re-runs are idempotent. */
export interface Rng {
  /** [0, 1) */
  next(): number
  /** Integer in [min, max], both inclusive. */
  int(min: number, max: number): number
  pick<T>(items: readonly T[]): T
  chance(probability: number): boolean
  /** Pick by weight: `[[value, weight], …]`. */
  weighted<T>(items: readonly (readonly [T, number])[]): T
  /** `count` distinct items, order shuffled. */
  sample<T>(items: readonly T[], count: number): T[]
}

/** mulberry32 — small, fast, good enough for invented data, and deterministic. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1))
  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) throw new Error('pick from an empty list')
    return items[int(0, items.length - 1)]
  }
  return {
    next,
    int,
    pick,
    chance: (probability) => next() < probability,
    weighted: <T>(items: readonly (readonly [T, number])[]): T => {
      const total = items.reduce((sum, [, weight]) => sum + weight, 0)
      let roll = next() * total
      for (const [value, weight] of items) {
        roll -= weight
        if (roll < 0) return value
      }
      return items[items.length - 1][0]
    },
    sample: <T>(items: readonly T[], count: number): T[] => {
      const copy = [...items]
      for (let i = copy.length - 1; i > 0; i--) {
        const j = int(0, i)
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
      }
      return copy.slice(0, Math.min(count, copy.length))
    },
  }
}

/** The one seed of the simulated world. Change it and every invented row changes. */
export const SIMULATION_SEED = 20261207

export interface SimulatedUnitRef {
  id: string
  /** For ids only. */
  key: string
  /** The name people read. */
  code: string
  buildingKey: string
  residentIds: string[]
  placementIds: string[]
}

/**
 * What every simulation module receives. Modules only ever write rows that
 * belong to these ids (or are children of them), with deterministic ids and
 * `onConflictDoNothing`, so a second run changes nothing.
 */
export interface SimulationContext {
  db: SimulationDb
  rng: Rng
  /** "Today" for the world: events, expiry dates and check-ins are relative to it. */
  now: Date
  /** Every simulated HousingUnit, with who lives there. */
  units: SimulatedUnitRef[]
  /** Every simulated resident id (placed or not). */
  residentIds: string[]
  /** Active placement id by resident id. */
  placementByResident: Map<string, string>
  /** Simulated staff persona User ids by persona key (`lib/simulation/personas.ts`). */
  staffByPersona: Map<string, string>
  /** The client persona's resident id. */
  clientPersonaResidentId: string | null
  log: (message: string) => void
}

export interface SimulationModule {
  name: string
  run: (ctx: SimulationContext) => Promise<void>
}

/**
 * Deletes another stream's simulated child rows before residents, units and
 * users go. Each hook must restrict itself to rows pointing at simulated
 * parents (join to `isSimulated = true`), never by id prefix alone.
 */
export interface SimulationResetHook {
  name: string
  run: (db: SimulationDb) => Promise<void>
}

export type SimulationCommand =
  { kind: 'refuse'; reason: string } | { kind: 'seed' } | { kind: 'reset' }

/**
 * The CLI contract. Nothing happens without an explicit `--yes`: this script
 * writes to whatever DATABASE_URL names, and on the box that is the live
 * database real people use.
 */
export function parseSimulationArgs(argv: readonly string[]): SimulationCommand {
  const known = new Set(['--yes', '--reset'])
  const unknown = argv.filter((arg) => arg.startsWith('--') && !known.has(arg))
  if (unknown.length > 0) return { kind: 'refuse', reason: `unknown option ${unknown.join(' ')}` }
  if (!argv.includes('--yes')) {
    return {
      kind: 'refuse',
      reason: argv.includes('--reset')
        ? 'would DELETE every simulated row (isSimulated = true) and its children; add --yes'
        : 'would insert or update the simulated world (isSimulated = true rows only); add --yes',
    }
  }
  return argv.includes('--reset') ? { kind: 'reset' } : { kind: 'seed' }
}

/** Deterministic, readable ids: `sim-<kind>-<n>`. Never collide with cuid2 ids. */
export function simId(kind: string, ...parts: (string | number)[]): string {
  return ['sim', kind, ...parts.map((part) => String(part))].join('-')
}

export function daysFrom(now: Date, days: number): Date {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
}
