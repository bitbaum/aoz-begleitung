/** Who may issue and revoke claim links. Taking one: lib/auth/__tests__/accountkit-*. */
import { existsSync } from 'fs'
import { join } from 'path'
import { NextRequest } from 'next/server'

const mockIssue = vi.fn()
const mockRevoke = vi.fn()
vi.mock('@/lib/auth/claim-invites', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth/claim-invites')>()),
  issueClaimInvite: (...a: unknown[]) => mockIssue(...a),
  revokeClaimInvites: (...a: unknown[]) => mockRevoke(...a),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth', async () => ({
  getCurrentUser: (...a: unknown[]) => mockGetCurrentUser(...a),
}))
const mockPerson = vi.fn()
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: { query: { user: { findFirst: () => mockPerson() } } },
}))
vi.mock('@/lib/audit', async () => ({ logAudit: vi.fn() }))

function req(url: string, method = 'GET', body?: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

describe('/api/auth/claim-invite', () => {
  beforeEach(() => vi.clearAllMocks())

  it('requires a session', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { POST } = await import('../claim-invite/route')
    expect((await POST(req('/api/auth/claim-invite', 'POST', { userId: 'u1' }))).status).toBe(401)
  })

  it('requires users:manage', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'c', role: 'JOBCOACH', scope: 'OWN_DOMAIN' })
    const { POST } = await import('../claim-invite/route')
    expect((await POST(req('/api/auth/claim-invite', 'POST', { userId: 'u1' }))).status).toBe(403)
    expect(mockIssue).not.toHaveBeenCalled()
  })

  it('lets whoever runs the inspections hand out an inspector’s link, and nobody else’s', async () => {
    mockGetCurrentUser.mockResolvedValue({
      id: 'l',
      role: 'LIEGENSCHAFTEN',
      scope: 'OWN_DOMAIN',
      isSystemAdmin: false,
      isSimulated: false,
    })
    mockIssue.mockResolvedValue({ ok: true, token: 'raw', expiresAt: new Date('2026-11-04') })
    const { POST } = await import('../claim-invite/route')
    const ask = () => POST(req('/api/auth/claim-invite', 'POST', { userId: 'u1' }))

    for (const person of [
      { role: 'BETREUUNG', isSimulated: false },
      { role: 'TANDEM', isSimulated: false },
      { role: 'INSPEKTION', isSimulated: true },
    ]) {
      mockPerson.mockResolvedValue(person)
      expect((await ask()).status).toBe(403)
    }
    expect(mockIssue).not.toHaveBeenCalled()

    mockPerson.mockResolvedValue({ role: 'INSPEKTION', isSimulated: false })
    expect((await ask()).status).toBe(200)
  })

  it('issues a link for an administrator and can revoke it', async () => {
    mockGetCurrentUser.mockResolvedValue({
      id: 'admin',
      role: 'LEITUNG',
      scope: 'ALL_DOMAINS',
      isSystemAdmin: true,
    })
    mockIssue.mockResolvedValue({ ok: true, token: 'raw', expiresAt: new Date('2026-11-04') })
    const { POST, DELETE } = await import('../claim-invite/route')
    const res = await POST(req('/api/auth/claim-invite', 'POST', { userId: 'u1' }))
    expect(res.status).toBe(200)
    expect((await res.json()).data.url).toMatch(/\/claim\?token=raw$/)
    expect(mockIssue).toHaveBeenCalledWith('u1', 'admin')

    const del = await DELETE(req('/api/auth/claim-invite', 'DELETE', { userId: 'u1' }))
    expect(del.status).toBe(200)
    expect(mockRevoke).toHaveBeenCalledWith('u1')
  })
})

describe('quick access is gone', () => {
  it('has no /api/auth/demo route and no quick-access config', () => {
    const root = process.cwd()
    expect(existsSync(join(root, 'src/app/api/auth/demo/route.ts'))).toBe(false)
    expect(existsSync(join(root, 'src/lib/quick-access/config.ts'))).toBe(false)
  })
})
