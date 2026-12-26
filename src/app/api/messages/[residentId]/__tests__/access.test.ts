import { NextRequest } from 'next/server'
import { GET, POST } from '../route'

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  resident: vi.fn(),
  thread: vi.fn(),
  open: vi.fn(),
  append: vi.fn(),
  audit: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({ requireStaffAuth: mocks.auth }))
vi.mock('@/lib/messaging/queries', () => ({
  findMessageResident: mocks.resident,
  getOrCreateThread: mocks.thread,
  openAsTeam: mocks.open,
  appendMessage: mocks.append,
}))
vi.mock('@/lib/audit', () => ({ logAudit: mocks.audit }))
vi.mock('@/lib/logger', () => ({ logger: { errorWithCause: vi.fn() } }))

const staff = {
  id: 'staff-1',
  name: 'Staff',
  role: 'BETREUUNG',
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
  siteAccess: 'ASSIGNED_UNITS',
  assignedUnitIds: ['house-1'],
}
const params = { params: Promise.resolve({ residentId: 'resident-1' }) }
function request(method: string, desk = '') {
  return new NextRequest(`http://localhost/api/messages/resident-1${desk}`, {
    method,
    ...(method === 'POST'
      ? {
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ body: 'Eine Nachricht.' }),
        }
      : {}),
  })
}
beforeEach(() => {
  vi.resetAllMocks()
  mocks.auth.mockResolvedValue(staff)
  mocks.resident.mockResolvedValue({ id: 'resident-1' })
  mocks.thread.mockResolvedValue({ id: 'thread-1' })
  mocks.open.mockResolvedValue({ conversation: { id: 'thread-1' }, waiting: 0 })
  mocks.append.mockResolvedValue({ id: 'saved-1', createdAt: new Date() })
})

for (const [method, handler] of [
  ['GET', GET],
  ['POST', POST],
] as const) {
  describe(`${method} private staff conversation`, () => {
    it.each(['JOBCOACH', 'FREIWILLIGENARBEIT', 'LIEGENSCHAFTEN'])(
      'denies %s before touching any resident or thread',
      async (role) => {
        mocks.auth.mockResolvedValue({ ...staff, role })
        expect((await handler(request(method), params)).status).toBe(403)
        expect(mocks.resident).not.toHaveBeenCalled()
        expect(mocks.thread).not.toHaveBeenCalled()
        expect(mocks.open).not.toHaveBeenCalled()
        expect(mocks.append).not.toHaveBeenCalled()
      },
    )
    it('returns not found for a resident outside the staff unit scope', async () => {
      mocks.resident.mockResolvedValue(undefined)
      expect((await handler(request(method), params)).status).toBe(404)
      expect(mocks.resident).toHaveBeenCalledWith('resident-1', 'TEAM', staff)
      expect(mocks.thread).not.toHaveBeenCalled()
      expect(mocks.open).not.toHaveBeenCalled()
      expect(mocks.append).not.toHaveBeenCalled()
    })
    it.each([
      ['JOBCOACH', 'JOB', 200],
      ['JOBCOACH', 'VOLUNTEERING', 403],
      ['FREIWILLIGENARBEIT', 'JOB', 403],
      ['SOZIALARBEIT', 'JOB', 403],
      ['JOBCOACH', 'made-up', 403],
    ])('%s on the desk %s gets %i', async (role, desk, status) => {
      mocks.auth.mockResolvedValue({ ...staff, role })
      expect((await handler(request(method, `?desk=${desk}`), params)).status).toBe(status)
      expect(mocks.resident).toHaveBeenCalledTimes(status === 200 ? 1 : 0)
    })
    it('requires a staff session', async () => {
      mocks.auth.mockRejectedValue(new Error('no session'))
      expect((await handler(request(method), params)).status).toBe(401)
      expect(mocks.resident).not.toHaveBeenCalled()
    })
    it('allows care staff only after the scoped resident check', async () => {
      expect((await handler(request(method), params)).status).toBe(200)
      expect(mocks.resident).toHaveBeenCalledWith('resident-1', 'TEAM', staff)
      expect(mocks.resident.mock.invocationCallOrder[0]).toBeLessThan(
        (method === 'GET' ? mocks.open : mocks.thread).mock.invocationCallOrder[0],
      )
    })
  })
}
