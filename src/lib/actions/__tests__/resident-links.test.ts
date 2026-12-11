/**
 * «Lebt / zieht zusammen mit» — recording and removing a link: permission,
 * world, self-link and duplicate refused, the pair stored in one order.
 */
import { DatabaseError } from 'pg'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'
import { residentLink } from '@/lib/db'
import { residentIdInWorld, WorldMismatchError } from '@/lib/simulation/world'
import { addResidentLink, removeResidentLink } from '../resident-links'
import { RESIDENT_LINK_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'

const mockInsert = vi.fn()
const mockDelete = vi.fn()
const mockAssertInWorld = vi.fn()
const mockUser = vi.fn()

vi.mock('@/lib/simulation/world', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/simulation/world')>()),
  assertInWorld: (...a: unknown[]) => mockAssertInWorld(...a),
}))

vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: {
    insert: () => ({
      values: (v: unknown) => ({ returning: () => mockInsert(v) }),
    }),
    delete: () => ({
      where: (w: unknown) => ({ returning: () => mockDelete(w) }),
    }),
  },
}))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }))
vi.mock('@/lib/auth', () => ({ requireStaffAuth: () => mockUser() }))

const admin = { id: 'staff-1', role: 'ADMIN' as const, isSimulated: false }

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

beforeEach(() => {
  vi.clearAllMocks()
  mockUser.mockResolvedValue(admin)
  mockAssertInWorld.mockResolvedValue(undefined)
  mockInsert.mockResolvedValue([{ id: 'link-1' }])
  mockDelete.mockResolvedValue([{ id: 'link-1', residentId: 'a', linkedResidentId: 'b' }])
})

describe('addResidentLink', () => {
  it('stores the pair in one order, whichever page records it', async () => {
    const result = await addResidentLink(
      {},
      form({ residentId: 'zoe', linkedResidentId: 'alex', kind: 'PARTNER' }),
    )
    expect(result).toEqual({ ok: true })
    expect(mockInsert).toHaveBeenCalledWith({
      residentId: 'alex',
      linkedResidentId: 'zoe',
      kind: 'PARTNER',
      createdById: 'staff-1',
    })
  })

  it('checks both people are of the acting user’s world', async () => {
    await addResidentLink({}, form({ residentId: 'a', linkedResidentId: 'b', kind: 'FAMILY' }))
    expect(mockAssertInWorld).toHaveBeenCalledWith(admin, { residentIds: ['a', 'b'] })
  })

  it('refuses a person of the other world, and writes nothing', async () => {
    mockAssertInWorld.mockRejectedValue(new WorldMismatchError())
    const result = await addResidentLink(
      {},
      form({ residentId: 'a', linkedResidentId: 'demo-b', kind: 'PARTNER' }),
    )
    expect(result).toEqual({ error: L.errors.world })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('refuses a self-link', async () => {
    const result = await addResidentLink(
      {},
      form({ residentId: 'a', linkedResidentId: 'a', kind: 'PARTNER' }),
    )
    expect(result).toEqual({ error: L.errors.self })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('refuses an unknown kind', async () => {
    const result = await addResidentLink(
      {},
      form({ residentId: 'a', linkedResidentId: 'b', kind: 'NACHBAR' }),
    )
    expect(result).toEqual({ error: L.errors.kind })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('refuses a pair already linked (the unique index answers)', async () => {
    const violation = new DatabaseError('duplicate key', 0, 'error')
    violation.code = '23505'
    mockInsert.mockRejectedValue(violation)
    const result = await addResidentLink(
      {},
      form({ residentId: 'b', linkedResidentId: 'a', kind: 'PARTNER' }),
    )
    expect(result).toEqual({ error: L.errors.duplicate })
  })

  it('refuses a role without residents:write', async () => {
    mockUser.mockResolvedValue({ id: 'jc-1', role: 'JOBCOACH', isSimulated: false })
    const result = await addResidentLink(
      {},
      form({ residentId: 'a', linkedResidentId: 'b', kind: 'PARTNER' }),
    )
    expect(result).toEqual({ error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS })
    expect(mockInsert).not.toHaveBeenCalled()
  })
})

describe('removeResidentLink', () => {
  const dialect = new PgDialect()
  // Placeholder numbers shift with position; compare the SQL text without them.
  const render = (where: unknown) => dialect.sqlToQuery(where as SQL).sql.replace(/\$\d+/g, '?')

  it('deletes only a link whose two people are of the acting user’s world', async () => {
    const result = await removeResidentLink({}, form({ linkId: 'link-1', residentId: 'a' }))
    expect(result).toEqual({ ok: true })
    const sql = render(mockDelete.mock.calls[0][0])
    expect(sql).toContain(render(residentIdInWorld(admin, residentLink.residentId)))
    expect(sql).toContain(render(residentIdInWorld(admin, residentLink.linkedResidentId)))
  })

  it('answers «not found» for a link it may not touch', async () => {
    mockDelete.mockResolvedValue([])
    const result = await removeResidentLink({}, form({ linkId: 'link-x', residentId: 'a' }))
    expect(result).toEqual({ error: L.errors.world })
  })

  it('refuses a role without residents:write', async () => {
    mockUser.mockResolvedValue({ id: 'jc-1', role: 'JOBCOACH', isSimulated: false })
    const result = await removeResidentLink({}, form({ linkId: 'link-1', residentId: 'a' }))
    expect(result).toEqual({ error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS })
    expect(mockDelete).not.toHaveBeenCalled()
  })
})
