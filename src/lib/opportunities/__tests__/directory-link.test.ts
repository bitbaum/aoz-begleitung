/**
 * A listing may name its organisation's directory entry (optional).
 *
 * Two halves, because a select is a suggestion and a POST is not: the schema
 * accepts an empty choice or a well-formed id, and the action refuses an id
 * no directory entry has. `organisation` stays the required free text — the
 * link adds an address book entry, it does not replace the name.
 *
 * A simulated persona may create its own offers, but cannot edit a real one.
 */

import { OpportunityInputSchema, OpportunityUpdateSchema } from '@/lib/validation'
import { createOpportunity, updateOpportunity } from '@/lib/actions/opportunities'

const mockOpportunityFindFirst = vi.fn()
const mockDirectoryFindFirst = vi.fn()
const mockInsert = vi.fn()
const mockViewer = vi.fn()

vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: {
    query: {
      opportunity: { findFirst: (...a: unknown[]) => mockOpportunityFindFirst(...a) },
      directoryEntry: { findFirst: (...a: unknown[]) => mockDirectoryFindFirst(...a) },
    },
    insert: (...a: unknown[]) => mockInsert(...a),
    update: (...a: unknown[]) => mockInsert(...a),
  },
}))
// Translating happens after the response; it is not what is tested here.
vi.mock('next/server', async (actual) => ({
  ...(await actual<typeof import('next/server')>()),
  after: vi.fn(),
}))
vi.mock('next/cache', async () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', async () => ({ redirect: vi.fn() }))
vi.mock('@/lib/audit', async () => ({ logAudit: vi.fn() }))
vi.mock('@/lib/logger', async () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), errorWithCause: vi.fn() },
}))
vi.mock('@/lib/auth', async () => ({
  requirePermission: vi.fn(async () => mockViewer()),
}))

function listing(overrides: Record<string, string> = {}) {
  return {
    kind: 'VOLUNTEERING',
    title: 'Gartenhilfe',
    description: 'Mithilfe im Gemeinschaftsgarten.',
    organisation: 'Quartierverein',
    status: 'DRAFT',
    ...overrides,
  }
}

function form(values: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

beforeEach(() => {
  vi.clearAllMocks()
  mockViewer.mockReturnValue({ id: 'staff-1', role: 'JOBCOACH', isSimulated: false })
  mockOpportunityFindFirst.mockResolvedValue({ isSimulated: false })
})

describe('the schema', () => {
  it('reads the «none» option and a missing field as no link', () => {
    for (const value of [undefined, '', '   ']) {
      const parsed = OpportunityInputSchema.safeParse(
        value === undefined ? listing() : listing({ directoryEntryId: value }),
      )
      expect(parsed.success).toBe(true)
      if (parsed.success) expect(parsed.data.directoryEntryId).toBeNull()
    }
  })

  it('keeps a well-formed id, on create and on update', () => {
    const created = OpportunityInputSchema.safeParse(listing({ directoryEntryId: 'dir_123' }))
    expect(created.success && created.data.directoryEntryId).toBe('dir_123')

    const updated = OpportunityUpdateSchema.safeParse({
      ...listing({ directoryEntryId: 'dir_123' }),
      id: 'opp_1',
    })
    expect(updated.success && updated.data.directoryEntryId).toBe('dir_123')
  })

  it('refuses an id no row could have', () => {
    const parsed = OpportunityInputSchema.safeParse(listing({ directoryEntryId: 'x'.repeat(65) }))
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.includes('directoryEntryId'))).toBe(true)
    }
  })

  it('still requires the organisation as free text when an entry is linked', () => {
    const parsed = OpportunityInputSchema.safeParse(
      listing({ organisation: '', directoryEntryId: 'dir_123' }),
    )
    expect(parsed.success).toBe(false)
  })
})

describe('the action', () => {
  it('refuses an entry that does not exist, and writes nothing', async () => {
    mockDirectoryFindFirst.mockResolvedValue(undefined)

    const state = await createOpportunity({}, form(listing({ directoryEntryId: 'gone_1' })))

    expect(state.fieldErrors?.directoryEntryId?.length).toBeGreaterThan(0)
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('refuses the same on update', async () => {
    mockDirectoryFindFirst.mockResolvedValue(undefined)

    const state = await updateOpportunity(
      {},
      form({ ...listing({ directoryEntryId: 'gone_1' }), id: 'opp_1' }),
    )

    expect(state.fieldErrors?.directoryEntryId?.length).toBeGreaterThan(0)
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('does not look anything up when no entry is chosen', async () => {
    mockInsert.mockImplementation(() => {
      throw new Error('stop after validation')
    })

    await expect(createOpportunity({}, form(listing()))).rejects.toThrow()
    expect(mockDirectoryFindFirst).not.toHaveBeenCalled()
  })

  it('refuses a demo persona editing a real offer before directory access or writing', async () => {
    mockViewer.mockReturnValue({ id: 'persona-1', role: 'JOBCOACH', isSimulated: true })

    const state = await updateOpportunity(
      {},
      form({ ...listing({ directoryEntryId: 'dir_123' }), id: 'real-offer' }),
    )

    expect(state.error).toBeTruthy()
    expect(mockDirectoryFindFirst).not.toHaveBeenCalled()
    expect(mockInsert).not.toHaveBeenCalled()
  })
})

it.each([false, true])(
  'a new offer takes the authenticated world (%s), not a submitted flag',
  async (isSimulated) => {
    mockViewer.mockReturnValue({ id: 'staff-1', role: 'JOBCOACH', isSimulated })
    mockOpportunityFindFirst.mockResolvedValue(undefined)
    const values = vi.fn(() => ({ returning: async () => [{ id: 'new-offer' }] }))
    mockInsert.mockReturnValue({ values })
    await createOpportunity({}, form({ ...listing(), isSimulated: String(!isSimulated) }))
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ isSimulated, createdByUserId: 'staff-1' }),
    )
  },
)
