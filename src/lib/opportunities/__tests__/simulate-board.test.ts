import { buildBoardRows, simulateBoard } from '../../../../scripts/db/simulation/board'
import type { SimulationContext } from '../../../../scripts/db/simulation/context'

const input = {
  now: new Date('2026-12-08T10:00:00Z'),
  clientId: 'sim-client',
  jobcoachId: 'sim-coach',
  coordinatorId: 'sim-coordinator',
}

describe('isolated demonstration board', () => {
  it('is deterministic and makes every offer explicitly simulated', () => {
    const rows = buildBoardRows(input)
    expect(rows).toEqual(buildBoardRows(input))
    expect(rows.listings.map((row) => row.kind)).toEqual(['EMPLOYMENT', 'VOLUNTEERING'])
    for (const row of rows.listings) {
      expect(row.isSimulated).toBe(true)
      expect(row.title).toMatch(/^Demo:/)
      expect(row.organisation).toMatch(/kein echter Betrieb/)
      expect(row.description).toMatch(/niemand kontaktiert/)
      expect(row).not.toHaveProperty('contactEmail')
      expect(row).not.toHaveProperty('contactPhone')
    }
  })

  it('gives the client a decision and the coordinator an unanswered interest', () => {
    const { listings, applications } = buildBoardRows(input)
    expect(applications.every((a) => a.residentId === input.clientId)).toBe(true)
    expect(applications.map((a) => a.opportunityId)).toEqual(listings.map((o) => o.id))
    expect(applications[0]).toMatchObject({
      createdBy: 'STAFF',
      supportedByUserId: input.jobcoachId,
      stage: 'INTERESTED',
    })
    expect(applications[1]).toMatchObject({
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
