import { permitRequirementIsStated } from '@/lib/config/opportunities'
import { buildBoardRows } from '@/lib/simulation/demo-board'
import { simulateBoard } from '../../../../scripts/db/simulation/board'
import type { SimulationContext } from '../../../../scripts/db/simulation/context'

const input = {
  now: new Date('2026-12-08T10:00:00Z'),
  clientId: 'sim-client',
  jobcoachId: 'sim-coach',
  coordinatorId: 'sim-coordinator',
  otherResidentIds: ['sim-a', 'sim-b', 'sim-c', 'sim-d', 'sim-e', 'sim-f', 'sim-g'],
}

describe('isolated demonstration board', () => {
  it('is deterministic and makes every offer explicitly simulated', () => {
    const rows = buildBoardRows(input)
    expect(rows).toEqual(buildBoardRows(input))
    for (const row of rows.listings) {
      expect(row.isSimulated).toBe(true)
      expect(row.organisation).toMatch(/\(erfunden\)$/)
      // Reserved for examples: no mail ever arrives there.
      expect(row.contactEmail ?? '@x.example').toMatch(/@[a-z-]+\.example$/)
      expect(row).not.toHaveProperty('contactPhone')
    }
  })

  it('leaves the client plenty to choose from, across kinds and German levels', () => {
    const { listings, applications } = buildBoardRows(input)
    const own = new Set(
      applications.filter((a) => a.residentId === input.clientId).map((a) => a.opportunityId),
    )
    const open = listings.filter((row) => row.status === 'PUBLISHED' && !own.has(row.id))
    expect(open.length).toBeGreaterThanOrEqual(7)
    expect(new Set(open.map((row) => row.kind)).size).toBeGreaterThanOrEqual(5)
    expect(new Set(open.map((row) => row.germanLevel)).size).toBeGreaterThanOrEqual(4)
  })

  it('publishes nothing the publish rule would refuse', () => {
    for (const row of buildBoardRows(input).listings) {
      if (row.status !== 'PUBLISHED') continue
      expect(permitRequirementIsStated(row.kind, row.permitRequirement)).toBe(true)
    }
  })

  it('gives the client a decision and the coordinator an unanswered interest', () => {
    const { applications } = buildBoardRows(input)
    expect(applications[0]).toMatchObject({
      residentId: input.clientId,
      createdBy: 'STAFF',
      supportedByUserId: input.jobcoachId,
      stage: 'INTERESTED',
    })
    expect(applications[1]).toMatchObject({
      residentId: input.clientId,
      createdBy: 'RESIDENT',
      supportedByUserId: null,
      stage: 'INTERESTED',
    })
  })

  it('refuses a deterministic listing id already owned by the real world', async () => {
    const insert = vi.fn()
    const db = {
      query: {
        resident: { findMany: vi.fn(async () => [{ id: input.clientId }]) },
        user: {
          findMany: vi.fn(async () => [{ id: input.jobcoachId }, { id: input.coordinatorId }]),
        },
        opportunity: { findMany: vi.fn(async () => [{ isSimulated: false }]) },
      },
      insert,
      transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
    }
    const result = await simulateBoard({
      db,
      now: input.now,
      residentIds: [input.clientId],
      clientPersonaResidentId: input.clientId,
      staffByPersona: new Map([
        ['jobcoach', input.jobcoachId],
        ['freiwilligenarbeit', input.coordinatorId],
      ]),
    } as unknown as SimulationContext)
    expect(result.reason).toBe('listing id belongs to real data')
    expect(insert).not.toHaveBeenCalled()
  })

  it('never writes if the actual parents are not all simulated', async () => {
    const insert = vi.fn()
    const db = {
      query: {
        resident: { findMany: vi.fn(async () => []) },
        user: {
          findMany: vi.fn(async () => [{ id: input.jobcoachId }, { id: input.coordinatorId }]),
        },
      },
      insert,
    }
    const result = await simulateBoard({
      db,
      now: input.now,
      residentIds: [input.clientId],
      clientPersonaResidentId: input.clientId,
      staffByPersona: new Map([
        ['jobcoach', input.jobcoachId],
        ['freiwilligenarbeit', input.coordinatorId],
      ]),
    } as unknown as SimulationContext)
    expect(result.written).toBe(0)
    expect(insert).not.toHaveBeenCalled()
  })
})
