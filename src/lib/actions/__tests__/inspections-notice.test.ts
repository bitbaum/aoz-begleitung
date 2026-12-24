/**
 * Scheduling an inspection mails the household (S3) — and a failing mail
 * never fails the booking: the portal card shows the visit either way.
 */
import { logAudit } from '@/lib/audit'
import { sendEmail } from '@/lib/email/service'
import { cancelInspection, scheduleInspection } from '../inspections'

const STAFF = { id: 'staff-1', name: 'Hausverwaltung', role: 'ADMIN' as const, isSimulated: false }
const requirePermission = vi.fn()
vi.mock('@/lib/auth', async () => ({
  getCurrentUser: vi.fn(),
  requirePermission: (...a: unknown[]) => requirePermission(...a),
}))

const updateReturning = vi.fn()
const findInspection = vi.fn()
vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: {
    query: { inspection: { findFirst: () => findInspection() } },
    update: () => ({ set: () => ({ where: () => ({ returning: () => updateReturning() }) }) }),
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), errorWithCause: vi.fn() },
}))
vi.mock('@/lib/email/service', () => ({ sendEmail: vi.fn().mockResolvedValue(true) }))
vi.mock('@/lib/housing-ops/queries', () => ({
  findActiveInspector: vi.fn().mockResolvedValue({ id: 'insp-user', name: 'Petra Muster' }),
  residentsLivingIn: vi.fn().mockResolvedValue(2),
}))
vi.mock('@/lib/housing-ops/inspector-accounts', () => ({
  listInspectors: vi.fn(),
  provisionInspector: vi.fn(),
  staffEmail: vi.fn().mockResolvedValue('petra@example.ch'),
}))
const notices = vi.fn()
vi.mock('@/lib/notifications/inspection-notice', () => ({
  sendInspectionNotices: (...a: unknown[]) => notices(...a),
}))

function form() {
  const data = new FormData()
  data.set('inspectionId', 'insp1')
  data.set('inspectorId', 'insp-user')
  data.set('from', '2099-03-02T09:00')
  data.set('until', '2099-03-02T11:00')
  return data
}

beforeEach(() => {
  vi.clearAllMocks()
  requirePermission.mockResolvedValue(STAFF)
  findInspection.mockResolvedValue({
    id: 'insp1',
    kind: 'PERIODIC_GENERAL',
    status: 'TO_SCHEDULE',
    housingUnit: { id: 'u1', code: 'W-1', address: 'Musterweg 1' },
    spot: null,
  })
  updateReturning.mockResolvedValue([{ id: 'insp1' }])
  notices.mockResolvedValue({ sent: 2 })
})

it('mails the household with who, when and why of the booking', async () => {
  const state = await scheduleInspection({}, form())
  expect(state.ok).toBe(true)
  expect(notices).toHaveBeenCalledTimes(1)
  const [actor, unitId, visit] = notices.mock.calls[0]
  expect(actor).toBe(STAFF)
  expect(unitId).toBe('u1')
  expect(visit).toMatchObject({
    id: 'insp1',
    kind: 'PERIODIC_GENERAL',
    inspectorName: 'Petra Muster',
  })
  expect(visit.from).toBeInstanceOf(Date)
  expect(state.message).toContain('2 davon auch per E-Mail')
  expect(vi.mocked(logAudit).mock.calls[0][0].changes).toMatchObject({ householdEmailed: 2 })
})

it('a failing mail does not fail the booking', async () => {
  notices.mockRejectedValue(new Error('db gone'))
  const state = await scheduleInspection({}, form())
  expect(state).toMatchObject({ ok: true })
  expect(state.error).toBeUndefined()
  expect(vi.mocked(logAudit)).toHaveBeenCalledTimes(1)
})

it('a booking that lost the race mails nobody', async () => {
  updateReturning.mockResolvedValue([])
  const state = await scheduleInspection({}, form())
  expect(state.error).toBeDefined()
  expect(notices).not.toHaveBeenCalled()
})

describe('a booked visit that will not happen as told', () => {
  const booked = (over = {}) => ({
    id: 'insp1',
    kind: 'PERIODIC_GENERAL',
    status: 'SCHEDULED',
    scheduledFor: new Date('2099-03-01T08:00:00Z'),
    scheduledUntil: new Date('2099-03-01T10:00:00Z'),
    housingUnit: { id: 'u1', code: 'W-1', address: 'Musterweg 1' },
    spot: null,
    inspector: { id: 'insp-old', name: 'Alt Beispiel' },
    ...over,
  })

  it('a new inspector: the one booked before is told too', async () => {
    findInspection.mockResolvedValue(booked())
    const state = await scheduleInspection({}, form())
    expect(sendEmail).toHaveBeenCalledTimes(2)
    expect(state.message).toContain('Alt Beispiel weiss per E-Mail')
  })

  it('cancelled: the household and the inspector are told', async () => {
    findInspection.mockResolvedValue(booked())
    const state = await cancelInspection(form())
    expect(state.ok).toBe(true)
    expect(notices.mock.calls[0][3]).toEqual({ cancelled: true })
    expect(state.message).toContain('Alle in der Wohnung wissen es')
  })

  it('cancelled without mail: the screen says whom to phone', async () => {
    findInspection.mockResolvedValue(booked())
    vi.mocked(sendEmail).mockResolvedValueOnce(false)
    notices.mockResolvedValue({})
    const state = await cancelInspection(form())
    expect(state.message).toContain('Bitte rufen Sie Alt Beispiel an')
    expect(state.message).toContain('telefonisch')
  })

  it('cancelled before it was booked: nobody was told, nobody is', async () => {
    findInspection.mockResolvedValue(booked({ status: 'TO_SCHEDULE', inspector: null }))
    expect((await cancelInspection(form())).ok).toBe(true)
    expect(notices).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })
})
