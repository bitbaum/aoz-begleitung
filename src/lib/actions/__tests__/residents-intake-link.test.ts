/**
 * «Zieht zusammen mit» at intake: the optional link is recorded through the
 * one link writer (world, self, duplicate checks live there), and a refused
 * link never loses the person just created.
 */
import { DatabaseError } from 'pg'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { createResident } from '../residents'

const mockLink = vi.fn()
const mockInsert = vi.fn()

vi.mock('@/lib/housing-ops/resident-links', () => ({
  insertResidentLink: (...a: unknown[]) => mockLink(...a),
}))
vi.mock('@/lib/validation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  validateFormData: () => ({}),
}))
vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: { insert: () => ({ values: (v: unknown) => ({ returning: () => mockInsert(v) }) }) },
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
const user = { id: 'staff-1', role: 'ADMIN', isSimulated: false }
vi.mock('@/lib/auth', () => ({ requirePermission: vi.fn(async () => user) }))

beforeEach(() => {
  vi.clearAllMocks()
  mockInsert.mockResolvedValue([{ id: 'diana' }])
  mockLink.mockResolvedValue({ ok: true, id: 'link-1' })
})

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

describe('createResident — zieht zusammen mit', () => {
  it('records the link to the chosen person', async () => {
    await expect(
      createResident(form({ movesWithResidentId: 'alex', movesWithKind: 'FAMILY' })),
    ).rejects.toThrow('REDIRECT /matching?resident=diana&new=1')
    expect(mockLink).toHaveBeenCalledWith(user, {
      a: 'diana',
      b: 'alex',
      kind: 'FAMILY',
      createdById: 'staff-1',
    })
  })

  it('records nothing when nobody is chosen', async () => {
    await expect(createResident(form({ movesWithResidentId: '' }))).rejects.toThrow('REDIRECT')
    expect(mockLink).not.toHaveBeenCalled()
  })

  it('says it when the code is taken, instead of breaking the page', async () => {
    mockInsert.mockRejectedValue(
      Object.assign(new DatabaseError('duplicate', 9, 'error'), { code: '23505' }),
    )
    await expect(createResident(form({}))).resolves.toEqual({
      success: false,
      error: ERROR_MESSAGES.RESIDENT_CODE_EXISTS,
    })
  })

  it('still creates the person when the link is refused', async () => {
    mockLink.mockResolvedValue({ ok: false, error: 'world' })
    await expect(createResident(form({ movesWithResidentId: 'demo-x' }))).rejects.toThrow(
      'REDIRECT /matching?resident=diana&new=1',
    )
    expect(mockInsert).toHaveBeenCalled()
  })
})
