import { NextRequest } from 'next/server'

const mockAuthorizeStaff = vi.fn()
const mockFindFirstUser = vi.fn()
const mockCountAdmins = vi.fn()
const mockUpdateReturning = vi.fn()
const mockFindFirstIdentity = vi.fn()
const mockDeleteSessions = vi.fn()
const mockLogAudit = vi.fn()

vi.mock('@/lib/auth', () => ({
  authorizeStaff: (...args: unknown[]) => mockAuthorizeStaff(...args),
}))

vi.mock('@/lib/audit', () => ({
  logAudit: (...args: unknown[]) => mockLogAudit(...args),
}))

vi.mock('@/lib/db', () => ({
  user: { id: 'id', active: 'active', isSystemAdmin: 'isSystemAdmin', isSimulated: 'isSimulated' },
  accountIdentity: { staffId: 'staffId', sharedUserId: 'sharedUserId' },
  sharedAuthSession: { userId: 'userId' },
  db: {
    query: {
      user: { findFirst: (...args: unknown[]) => mockFindFirstUser(...args) },
      accountIdentity: { findFirst: (...args: unknown[]) => mockFindFirstIdentity(...args) },
    },
    select: () => ({
      from: () => ({
        where: (...args: unknown[]) => mockCountAdmins(...args),
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({
          returning: (...args: unknown[]) => mockUpdateReturning(...args),
        }),
      }),
    }),
    delete: () => ({
      where: (...args: unknown[]) => mockDeleteSessions(...args),
    }),
  },
}))

import { PATCH } from '../route'

const ADMIN_ACTOR = {
  id: 'admin-1',
  name: 'Admin One',
  email: 'admin@example.ch',
  role: 'BETREUUNG',
  scope: 'ALL_DOMAINS',
  isSystemAdmin: true,
  siteAccess: 'ALL_UNITS',
  assignedUnitIds: [],
  impersonatorId: null,
  isSimulated: false,
}

function makeReq(body: unknown) {
  return new NextRequest('http://localhost/api/staff/staff-2', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAuthorizeStaff.mockResolvedValue({ ok: true, user: ADMIN_ACTOR })
  mockFindFirstIdentity.mockResolvedValue(null)
  mockDeleteSessions.mockResolvedValue(undefined)
  mockLogAudit.mockResolvedValue(undefined)
})

describe('PATCH /api/staff/[id]', () => {
  it('blocks unauthorized callers via authorizeStaff', async () => {
    mockAuthorizeStaff.mockResolvedValue({
      ok: false,
      status: 403,
    })

    const res = await PATCH(makeReq({ role: 'JOBCOACH' }), {
      params: Promise.resolve({ id: 'staff-2' }),
    })
    expect(res.status).toBe(403)
    expect(mockAuthorizeStaff).toHaveBeenCalledWith('users:manage')
  })

  it('rejects the retired ADMIN role', async () => {
    const res = await PATCH(makeReq({ role: 'ADMIN' }), {
      params: Promise.resolve({ id: 'staff-2' }),
    })
    expect(res.status).toBe(400)
  })

  it('hides cross-world (simulated vs real) targets with 404', async () => {
    mockFindFirstUser.mockResolvedValue({
      id: 'sim-1',
      name: 'Sim Staff',
      role: 'JOBCOACH',
      scope: 'OWN_DOMAIN',
      isSystemAdmin: false,
      active: true,
      isSimulated: true,
    })

    const res = await PATCH(makeReq({ role: 'SOZIALARBEIT' }), {
      params: Promise.resolve({ id: 'sim-1' }),
    })
    expect(res.status).toBe(404)
  })

  it('refuses self-deactivation and self-demotion', async () => {
    mockFindFirstUser.mockResolvedValue({
      id: 'admin-1',
      name: 'Admin One',
      role: 'BETREUUNG',
      scope: 'ALL_DOMAINS',
      isSystemAdmin: true,
      active: true,
      isSimulated: false,
    })

    const deactivate = await PATCH(makeReq({ active: false }), {
      params: Promise.resolve({ id: 'admin-1' }),
    })
    expect(deactivate.status).toBe(400)

    const demote = await PATCH(makeReq({ isSystemAdmin: false }), {
      params: Promise.resolve({ id: 'admin-1' }),
    })
    expect(demote.status).toBe(400)
  })

  it('refuses deactivating the last active system administrator', async () => {
    mockFindFirstUser.mockResolvedValue({
      id: 'admin-2',
      name: 'Only Active Admin',
      role: 'BETREUUNG',
      scope: 'ALL_DOMAINS',
      isSystemAdmin: true,
      active: true,
      isSimulated: false,
    })
    mockCountAdmins.mockResolvedValue([{ total: 1 }])

    const res = await PATCH(makeReq({ active: false }), {
      params: Promise.resolve({ id: 'admin-2' }),
    })
    expect(res.status).toBe(400)
  })

  it('updates role/scope, revokes shared sessions on deactivation, and logs audit', async () => {
    mockFindFirstUser.mockResolvedValue({
      id: 'staff-2',
      name: 'Coach Two',
      role: 'JOBCOACH',
      scope: 'OWN_DOMAIN',
      isSystemAdmin: false,
      active: true,
      isSimulated: false,
    })
    mockUpdateReturning.mockResolvedValue([
      {
        id: 'staff-2',
        name: 'Coach Two',
        role: 'SOZIALARBEIT',
        scope: 'OWN_DOMAIN',
        isSystemAdmin: false,
        active: false,
      },
    ])
    mockFindFirstIdentity.mockResolvedValue({ sharedUserId: 'aoz-staff:staff-2' })

    const res = await PATCH(makeReq({ role: 'SOZIALARBEIT', active: false }), {
      params: Promise.resolve({ id: 'staff-2' }),
    })
    expect(res.status).toBe(200)
    expect(mockDeleteSessions).toHaveBeenCalledTimes(1)
    expect(mockLogAudit).toHaveBeenCalledTimes(1)
  })
})
