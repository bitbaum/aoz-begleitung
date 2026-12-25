/**
 * `sendTandemMessage` — the only way into a pair thread. Only the two members
 * of an ACTIVE tandem, in its world, may post; a coordinator has no session
 * this action recognises; a third party is refused like a stranger.
 */
import type { TandemThreadSubject, TandemThreadViewer } from '@/lib/tandem/thread'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/headers', () => ({ headers: vi.fn() }))

const portalResident = vi.fn()
vi.mock('@/lib/portal-auth', () => ({ getPortalResident: () => portalResident() }))
const volunteerSession = vi.fn()
vi.mock('@/lib/auth', () => ({
  getCurrentVolunteer: () => volunteerSession(),
  requirePermission: vi.fn(),
}))

const volunteerRow = vi.fn()
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: { query: { tandemVolunteer: { findFirst: () => volunteerRow() } } },
}))

// The I/O is faked; the access rule is the real one.
const subject = vi.fn<() => TandemThreadSubject>()
const viewers = vi.fn<(kind: string) => TandemThreadViewer | null>()
const append = vi.fn()
/** Forces the access answer, to pin that a READ access never writes. */
let forcedAccess: 'read' | null = null
vi.mock('@/lib/tandem/messages', async () => {
  const { tandemThreadAccess } = await import('@/lib/tandem/thread')
  return {
    clientViewer: async () => viewers('CLIENT'),
    volunteerViewer: async () => viewers('VOLUNTEER'),
    openThread: async (_id: string, viewer: TandemThreadViewer) => {
      const access = forcedAccess ?? tandemThreadAccess(subject(), viewer)
      return access ? { subject: subject(), access } : null
    },
    appendTandemMessage: (...a: unknown[]) => append(...a),
  }
})
const notify = vi.fn()
vi.mock('@/lib/notifications/tandem-messages', () => ({
  notifyTandemMessage: (...a: unknown[]) => notify(...a),
}))

import { sendTandemMessage } from '../tandem'

const TANDEM: TandemThreadSubject = {
  id: 't1',
  status: 'ACTIVE',
  residentId: 'r1',
  volunteerId: 'v1',
  volunteerUserId: 'u1',
  residentSimulated: false,
  volunteerSimulated: false,
}

function asClient(residentId = 'r1', isSimulated = false) {
  portalResident.mockResolvedValue({ id: residentId, code: 'C' })
  viewers.mockImplementation((kind) =>
    kind === 'CLIENT' ? { kind: 'CLIENT', residentId, isSimulated } : null,
  )
}
function asVolunteer(volunteerId = 'v1', userId = 'u1') {
  volunteerSession.mockResolvedValue({ id: userId })
  volunteerRow.mockResolvedValue({ id: volunteerId })
  viewers.mockImplementation((kind) =>
    kind === 'VOLUNTEER' ? { kind: 'VOLUNTEER', volunteerId, userId, isSimulated: false } : null,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  forcedAccess = null
  portalResident.mockResolvedValue(null)
  volunteerSession.mockResolvedValue(null)
  volunteerRow.mockResolvedValue(undefined)
  subject.mockReturnValue(TANDEM)
  append.mockImplementation(async (_t, party, body, replyToId) => ({
    id: 'm1',
    authorResidentId: party.kind === 'resident' ? party.residentId : null,
    authorUserId: party.kind === 'staff' ? party.userId : null,
    body,
    createdAt: new Date(),
    readAt: null,
    replyToId,
  }))
  notify.mockResolvedValue('sent')
})

it('the client posts as the resident, and the volunteer is told', async () => {
  asClient()
  const result = await sendTandemMessage('CLIENT', 't1', 'Hallo!')
  expect(result.ok).toBe(true)
  expect(append).toHaveBeenCalledWith('t1', { kind: 'resident', residentId: 'r1' }, 'Hallo!', null)
  expect(notify).toHaveBeenCalledWith(TANDEM, 'CLIENT')
})

it('the volunteer posts as their TANDEM account', async () => {
  asVolunteer()
  expect((await sendTandemMessage('VOLUNTEER', 't1', 'Grüezi')).ok).toBe(true)
  expect(append).toHaveBeenCalledWith('t1', { kind: 'staff', userId: 'u1' }, 'Grüezi', null)
})

it('a third party — another client or volunteer — is refused and nothing is written', async () => {
  asClient('r2')
  expect(await sendTandemMessage('CLIENT', 't1', 'x')).toEqual({ ok: false, error: 'NOT_YOURS' })
  asVolunteer('v2', 'u2')
  expect(await sendTandemMessage('VOLUNTEER', 't1', 'x')).toEqual({
    ok: false,
    error: 'NOT_YOURS',
  })
  expect(append).not.toHaveBeenCalled()
  expect(notify).not.toHaveBeenCalled()
})

it('a coordinator has no member session here and cannot post', async () => {
  // Staff sessions are neither a portal client nor a TANDEM volunteer.
  expect(await sendTandemMessage('CLIENT', 't1', 'x')).toEqual({ ok: false, error: 'SIGNED_OUT' })
  expect(await sendTandemMessage('VOLUNTEER', 't1', 'x')).toEqual({
    ok: false,
    error: 'SIGNED_OUT',
  })
  expect(append).not.toHaveBeenCalled()
})

it.each(['PROPOSED', 'ENDED'] as const)('a %s tandem takes no message', async (status) => {
  subject.mockReturnValue({ ...TANDEM, status })
  asClient()
  expect(await sendTandemMessage('CLIENT', 't1', 'x')).toEqual({ ok: false, error: 'NOT_YOURS' })
  expect(append).not.toHaveBeenCalled()
})

it('a write across worlds is refused', async () => {
  // A /demo persona carrying a real client's id reaches nothing.
  asClient('r1', true)
  expect(await sendTandemMessage('CLIENT', 't1', 'x')).toEqual({ ok: false, error: 'NOT_YOURS' })
  expect(append).not.toHaveBeenCalled()
})

it('read access (the coordination’s) never writes, even for a resolved member', async () => {
  asClient()
  forcedAccess = 'read'
  expect(await sendTandemMessage('CLIENT', 't1', 'x')).toEqual({ ok: false, error: 'NOT_YOURS' })
  expect(append).not.toHaveBeenCalled()
})

it('an empty message is not a message', async () => {
  asClient()
  expect(await sendTandemMessage('CLIENT', 't1', '   ')).toEqual({ ok: false, error: 'INVALID' })
  expect(append).not.toHaveBeenCalled()
})

it('a failing mail does not fail the message', async () => {
  asClient()
  notify.mockRejectedValue(new Error('smtp down'))
  expect((await sendTandemMessage('CLIENT', 't1', 'Hallo')).ok).toBe(true)
})
