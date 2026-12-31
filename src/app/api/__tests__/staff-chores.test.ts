import { NextRequest } from 'next/server'
import { POST } from '@/app/api/chores/route'

const mockAuthorizeStaff = vi.fn()
vi.mock('@/lib/auth', async () => ({
  authorizeStaff: (permission: string) => mockAuthorizeStaff(permission),
}))

const mockUnitFindFirst = vi.fn()
const mockTaskCreate = vi.fn()
vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: {
    query: {
      housingUnit: { findFirst: (...args: unknown[]) => mockUnitFindFirst(...args) },
    },
    insert: vi.fn(() => ({
      values: (v: unknown) => ({
        returning: (): Promise<unknown[]> => mockTaskCreate(v),
      }),
    })),
  },
}))

const mockLogAudit = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/audit', async () => ({ logAudit: (...args: unknown[]) => mockLogAudit(...args) }))
vi.mock('@/lib/logger', async () => ({
  logger: { errorWithCause: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

/**
 * Chores could only ever be created by a resident, because the only route that
 * made one read its unit from the author's own placement — an assumption that
 * silently excluded everybody who does not live in a unit.
 */

function post(fields: Record<string, string>) {
  const body = new FormData()
  for (const [key, value] of Object.entries(fields)) body.append(key, value)

  return POST(new NextRequest('http://localhost/api/chores', { method: 'POST', body }))
}

const VALID = {
  housingUnitId: 'unit-1',
  title: 'Küche putzen',
  taskType: 'RECURRING_SCHEDULED',
  category: 'CLEANING',
  priority: 'NORMAL',
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAuthorizeStaff.mockResolvedValue({
    ok: true,
    user: { id: 'staff-1', name: 'M. Keller', role: 'ADMIN' },
  })
  mockUnitFindFirst.mockResolvedValue({ id: 'unit-1', code: 'DEMO-U05' })
  mockTaskCreate.mockImplementation((values: unknown) =>
    Promise.resolve([{ id: 'task-1', ...(values as object) }]),
  )
})

describe('POST /api/chores (staff)', () => {
  it('refuses without a staff session', async () => {
    mockAuthorizeStaff.mockResolvedValue({ ok: false, status: 401 })

    const response = await post(VALID)

    expect(response.status).toBe(401)
    expect(mockTaskCreate).not.toHaveBeenCalled()
  })

  it('refuses an account that may not see housing, such as the external inspector', async () => {
    mockAuthorizeStaff.mockResolvedValue({ ok: false, status: 403 })

    const response = await post(VALID)

    expect(response.status).toBe(403)
    expect(mockAuthorizeStaff).toHaveBeenCalledWith('housing:read')
    expect(mockTaskCreate).not.toHaveBeenCalled()
  })

  it('creates the task against the chosen unit', async () => {
    const response = await post(VALID)

    expect(response.status).toBe(200)
    expect(mockTaskCreate).toHaveBeenCalledWith(
      expect.objectContaining({ housingUnitId: 'unit-1', title: 'Küche putzen' }),
    )
  })

  it('records the staff member as the author', async () => {
    // Not left blank: the fairness balance credits whoever COMPLETES a task, so
    // authorship changes no numbers — it changes whether residents can tell
    // where a chore came from. One appearing with no author reads as somebody
    // quietly adding work.
    await post(VALID)

    expect(mockTaskCreate).toHaveBeenCalledWith(
      expect.objectContaining({ createdByStaff: 'M. Keller' }),
    )
  })

  it('never attributes a staff task to a resident', async () => {
    await post(VALID)

    const [values] = mockTaskCreate.mock.calls[0]
    expect(values.createdByResidentId).toBeUndefined()
  })

  it('rejects a unit that does not exist rather than failing on the foreign key', async () => {
    // An id from a form is an id the caller chose. Without this the failure is
    // a Prisma FK error and a 500, which tells nobody anything.
    mockUnitFindFirst.mockResolvedValue(null)

    const response = await post({ ...VALID, housingUnitId: 'made-up' })

    expect(response.status).toBe(404)
    expect(mockTaskCreate).not.toHaveBeenCalled()
  })

  it('rejects a request with no unit at all', async () => {
    const { housingUnitId: _omitted, ...withoutUnit } = VALID
    const response = await post(withoutUnit)

    expect(response.status).toBe(400)
    expect(mockTaskCreate).not.toHaveBeenCalled()
  })

  it('rejects an empty title through the shared schema', async () => {
    // The same schema the resident form uses. Two definitions of what a task is
    // would drift into a task residents can see but not complete.
    const response = await post({ ...VALID, title: '' })

    expect(response.status).toBe(400)
    expect(mockTaskCreate).not.toHaveBeenCalled()
  })

  it('audits the creation', async () => {
    await post(VALID)

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CREATE',
        entity: 'HOUSEHOLD_TASK',
        changes: expect.objectContaining({ unit: 'DEMO-U05', createdBy: 'M. Keller' }),
      }),
    )
  })
})
