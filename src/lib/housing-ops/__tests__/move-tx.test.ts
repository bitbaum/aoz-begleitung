/**
 * The move's database side, against a recording fake transaction: a room's
 * move-out inspection is opened ONCE, and a stranded person is placed with
 * the room they left inspected.
 */
import { getTableName } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'
import { openMoveOutInspectionTx, placeWithoutPlacementTx, type Tx } from '../move'

vi.mock('@/lib/compatibility', () => ({
  calculateCompatibility: vi.fn(() => ({})),
  saveBidirectionalAssessment: vi.fn(),
}))
vi.mock('@/lib/compatibility/convert', () => ({ toResidentProfile: vi.fn(() => ({})) }))
vi.mock('@/lib/compatibility/placement-scores', () => ({
  calculateAverageScores: vi.fn(() => ({
    compatibilityScore: null,
    lifestyleScore: null,
    socialScore: null,
    practicalScore: null,
    riskScore: null,
  })),
}))

interface FakeOptions {
  openMoveOuts?: { kind: string; status: string; housingUnitId: string; spotId: string | null }[]
  resident?: { id: string; status: string } | null
  placements?: {
    id: string
    status: string
    endReason: string | null
    startDate: Date
    endDate: Date | null
    housingUnitId: string
    spotId: string | null
  }[]
  spot?: { status: string; housingUnitId: string } | null
}

function fakeTx(options: FakeOptions) {
  const inserts: { table: string; values: Record<string, unknown> }[] = []
  const updates: { table: string; values: Record<string, unknown> }[] = []
  const tx = {
    select: () => ({
      from: () => ({ where: () => Promise.resolve(options.openMoveOuts ?? []) }),
    }),
    insert: (table: never) => ({
      values: (values: Record<string, unknown>) => {
        const name = getTableName(table)
        inserts.push({ table: name, values })
        const rows = [{ id: `${name}-new` }]
        return {
          onConflictDoNothing: () => ({ returning: () => Promise.resolve(rows) }),
          returning: () => Promise.resolve(rows),
        }
      },
    }),
    update: (table: never) => ({
      set: (values: Record<string, unknown>) => {
        updates.push({ table: getTableName(table), values })
        return { where: () => Promise.resolve([]) }
      },
    }),
    query: {
      resident: { findFirst: vi.fn().mockResolvedValue(options.resident ?? null) },
      placement: {
        // first call: the person's own placements; later: who lives at the target
        findMany: vi
          .fn()
          .mockResolvedValueOnce(options.placements ?? [])
          .mockResolvedValue([]),
      },
      placementSpot: { findFirst: vi.fn().mockResolvedValue(options.spot ?? null) },
      housingUnit: { findFirst: vi.fn().mockResolvedValue({ spots: [{ id: 'free' }] }) },
    },
  }
  return { tx: tx as unknown as Tx, inserts, updates }
}

const ended = { id: 'p-old', housingUnitId: 'u-old', spotId: 's-old' }

describe('openMoveOutInspectionTx', () => {
  it('opens a move-out inspection for a room that has none open', async () => {
    const { tx, inserts } = fakeTx({})
    expect(await openMoveOutInspectionTx(tx, ended, 'staff-1')).toBe('Inspection-new')
    expect(inserts).toHaveLength(1)
    expect(inserts[0].values).toMatchObject({
      kind: 'MOVE_OUT',
      housingUnitId: 'u-old',
      spotId: 's-old',
      sourcePlacementId: 'p-old',
    })
  })

  it('opens none when the room already has an open one — once per room', async () => {
    const { tx, inserts } = fakeTx({
      openMoveOuts: [
        { kind: 'MOVE_OUT', status: 'TO_SCHEDULE', housingUnitId: 'u-old', spotId: 's-old' },
      ],
    })
    expect(await openMoveOutInspectionTx(tx, ended, 'staff-1')).toBeNull()
    expect(inserts).toHaveLength(0)
  })
})

describe('placeWithoutPlacementTx — finishing a move left half-done', () => {
  const strandedPlacement = {
    id: 'p-old',
    status: 'TRANSFERRED',
    endReason: 'REQUEST',
    startDate: new Date('2026-01-01'),
    endDate: new Date('2026-11-01'),
    housingUnitId: 'u-old',
    spotId: 's-old',
  }
  const input = { residentId: 'diana', targetHousingUnitId: 'u-new', targetSpotId: 's-new' }
  const freeSpot = { status: 'AVAILABLE', housingUnitId: 'u-new' }

  it('places the person, opens the left room’s inspection, and marks them placed', async () => {
    const { tx, inserts, updates } = fakeTx({
      resident: { id: 'diana', status: 'ACTIVE' },
      placements: [strandedPlacement],
      spot: freeSpot,
    })
    const result = await placeWithoutPlacementTx(tx, input, 'staff-1')

    expect(result).toMatchObject({
      wasUnfinishedMove: true,
      fromHousingUnitId: 'u-old',
      finishedPlacementId: 'p-old',
      moveOutInspectionId: 'Inspection-new',
      newPlacementId: 'Placement-new',
    })
    expect(inserts.map((i) => i.table)).toEqual(['Inspection', 'Placement'])
    expect(inserts[1].values).toMatchObject({
      residentId: 'diana',
      housingUnitId: 'u-new',
      spotId: 's-new',
      status: 'ACTIVE',
    })
    expect(updates).toContainEqual({ table: 'PlacementSpot', values: { status: 'OCCUPIED' } })
    expect(updates).toContainEqual({ table: 'Resident', values: { status: 'PLACED' } })
  })

  it('does not open a second inspection when the room already has one open', async () => {
    const { tx, inserts } = fakeTx({
      resident: { id: 'diana', status: 'ACTIVE' },
      placements: [strandedPlacement],
      spot: freeSpot,
      openMoveOuts: [
        { kind: 'MOVE_OUT', status: 'SCHEDULED', housingUnitId: 'u-old', spotId: 's-old' },
      ],
    })
    const result = await placeWithoutPlacementTx(tx, input, 'staff-1')
    expect(result.moveOutInspectionId).toBeNull()
    expect(inserts.map((i) => i.table)).toEqual(['Placement'])
  })

  it('places a linked person never housed without any inspection', async () => {
    const { tx, inserts } = fakeTx({
      resident: { id: 'kim', status: 'ACTIVE' },
      placements: [],
      spot: freeSpot,
    })
    const result = await placeWithoutPlacementTx(tx, { ...input, residentId: 'kim' }, null)
    expect(result.wasUnfinishedMove).toBe(false)
    expect(inserts.map((i) => i.table)).toEqual(['Placement'])
  })

  it('refuses someone who lives somewhere now, someone who left, and a taken spot', async () => {
    const housed = fakeTx({
      resident: { id: 'diana', status: 'PLACED' },
      placements: [{ ...strandedPlacement, status: 'ACTIVE', endReason: null, endDate: null }],
      spot: freeSpot,
    })
    await expect(placeWithoutPlacementTx(housed.tx, input, null)).rejects.toThrow(
      /cannot be transferred/,
    )
    const exited = fakeTx({ resident: { id: 'diana', status: 'EXITED' }, spot: freeSpot })
    await expect(placeWithoutPlacementTx(exited.tx, input, null)).rejects.toThrow(/not found/)
    const taken = fakeTx({
      resident: { id: 'diana', status: 'ACTIVE' },
      placements: [strandedPlacement],
      spot: { status: 'OCCUPIED', housingUnitId: 'u-new' },
    })
    await expect(placeWithoutPlacementTx(taken.tx, input, null)).rejects.toThrow(/not available/)
    expect(taken.inserts).toHaveLength(0)
  })
})
