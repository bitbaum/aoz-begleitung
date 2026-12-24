/**
 * completeTransfer — finishing a move left half-done (`place:<residentId>`),
 * and a household moving together (a linked person along).
 */
import { WorldMismatchError } from '@/lib/simulation/world'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { completeTransfer } from '../transfers'

const mockMove = vi.fn()
const mockPlace = vi.fn()
const mockAssertInWorld = vi.fn()

// What runs after the response has its own tests; here it is switched off.
vi.mock('next/server', () => ({ after: vi.fn() }))

vi.mock('@/lib/housing-ops/move', () => ({
  moveResidentTx: (...a: unknown[]) => mockMove(...a),
  placeWithoutPlacementTx: (...a: unknown[]) => mockPlace(...a),
}))

vi.mock('@/lib/simulation/world', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/simulation/world')>()),
  assertInWorld: (...a: unknown[]) => mockAssertInWorld(...a),
}))

const tx = {
  query: {
    placementSpot: {
      findMany: vi.fn().mockResolvedValue([{ id: 's1' }, { id: 's2' }, { id: 's3' }]),
    },
    placement: { findFirst: vi.fn().mockResolvedValue({ residentId: 'alex' }) },
  },
}

vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: {
    transaction: (fn: (t: unknown) => unknown) => fn(tx),
    query: { transferRequest: { findFirst: vi.fn() } },
  },
}))

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), errorWithCause: vi.fn(), info: vi.fn() },
}))
vi.mock('@/lib/auth', () => ({
  requireStaffAuth: vi.fn().mockResolvedValue({ id: 'staff-1', role: 'ADMIN', isSimulated: false }),
}))

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAssertInWorld.mockResolvedValue(undefined)
  mockPlace.mockResolvedValue({
    newPlacementId: 'p-new',
    fromHousingUnitId: 'u-old',
    moveOutInspectionId: 'insp-1',
    finishedPlacementId: 'p-old',
    wasUnfinishedMove: true,
  })
  mockMove.mockResolvedValue({
    fromHousingUnitId: 'u-old',
    newPlacementId: 'p-new-2',
    moveOutInspectionId: null,
  })
})

describe('completeTransfer — ?resident= for a move left unfinished', () => {
  it('places the stranded person in the chosen unit’s next free spot', async () => {
    await expect(
      completeTransfer({}, form({ 'place:diana': '', targetUnitId: 'u1' })),
    ).rejects.toThrow('REDIRECT /housing/u1?transferred=true')
    expect(mockAssertInWorld).toHaveBeenCalledWith(expect.anything(), { residentIds: ['diana'] })
    expect(mockPlace).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        residentId: 'diana',
        targetHousingUnitId: 'u1',
        targetSpotId: 's1',
      }),
      'staff-1',
    )
    expect(mockMove).not.toHaveBeenCalled()
  })

  it('refuses a person of the other world, and places nobody', async () => {
    mockAssertInWorld.mockImplementation(async (_viewer, refs: { residentIds?: string[] }) => {
      if (refs.residentIds?.includes('demo-diana')) throw new WorldMismatchError()
    })
    const result = await completeTransfer({}, form({ 'place:demo-diana': '', targetUnitId: 'u1' }))
    expect(result).toEqual({ error: ERROR_MESSAGES.RESIDENT_NOT_FOUND })
    expect(mockPlace).not.toHaveBeenCalled()
  })

  it('moves a household together: the mover and a linked person, distinct spots', async () => {
    await expect(
      completeTransfer({}, form({ 'move:pA': 's2', 'place:diana': '', targetUnitId: 'u1' })),
    ).rejects.toThrow('REDIRECT /housing/u1?transferred=true')
    expect(mockMove).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ currentPlacementId: 'pA', residentId: 'alex', targetSpotId: 's2' }),
      'staff-1',
    )
    expect(mockPlace).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ residentId: 'diana', targetSpotId: 's1' }),
      'staff-1',
    )
  })

  it('ignores a field that is not a mover', async () => {
    const result = await completeTransfer({}, form({ 'guest:x': '', targetUnitId: 'u1' }))
    expect(result.error).toBeTruthy()
    expect(mockPlace).not.toHaveBeenCalled()
    expect(mockMove).not.toHaveBeenCalled()
  })
})
