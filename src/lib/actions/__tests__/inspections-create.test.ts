/**
 * «Neue Inspektion» by hand: an optional room/spot, which must belong to the
 * chosen unit — a spot has no world of its own, so membership is the guard.
 */
import { WorldMismatchError } from '@/lib/simulation/world'
import { createInspection } from '../inspections'

const mockUnitFindFirst = vi.fn()
const mockInsert = vi.fn()
const mockAssertSpots = vi.fn()

vi.mock('@/lib/simulation/world', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/simulation/world')>()),
  assertSpotsOfUnit: (...a: unknown[]) => mockAssertSpots(...a),
}))

vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: {
    query: { housingUnit: { findFirst: (...a: unknown[]) => mockUnitFindFirst(...a) } },
    insert: () => ({ values: (v: unknown) => ({ returning: () => mockInsert(v) }) }),
  },
}))

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }))
vi.mock('@/lib/auth', () => ({
  getCurrentUser: vi.fn(),
  requirePermission: vi
    .fn()
    .mockResolvedValue({ id: 'staff-1', role: 'ADMIN', isSimulated: false }),
}))

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

beforeEach(() => {
  vi.clearAllMocks()
  mockUnitFindFirst.mockResolvedValue({ id: 'u1' })
  mockInsert.mockResolvedValue([{ id: 'insp-1' }])
  mockAssertSpots.mockResolvedValue(undefined)
})

describe('createInspection — the optional room', () => {
  it('creates an inspection for a room of the unit', async () => {
    await expect(
      createInspection(form({ housingUnitId: 'u1', spotId: 's1', kind: 'OTHER' })),
    ).rejects.toThrow('REDIRECT /inspections/insp-1')
    expect(mockAssertSpots).toHaveBeenCalledWith('u1', ['s1'])
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ housingUnitId: 'u1', spotId: 's1', kind: 'OTHER' }),
    )
  })

  it('refuses a room of another unit, and creates nothing', async () => {
    mockAssertSpots.mockRejectedValue(new WorldMismatchError())
    await expect(
      createInspection(form({ housingUnitId: 'u1', spotId: 'other-flat-room', kind: 'OTHER' })),
    ).rejects.toThrow('REDIRECT /inspections?error=invalid')
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('creates a whole-unit inspection when no room is chosen', async () => {
    await expect(
      createInspection(form({ housingUnitId: 'u1', spotId: '', kind: 'PERIODIC_GENERAL' })),
    ).rejects.toThrow('REDIRECT /inspections/insp-1')
    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ spotId: null }))
  })
})
