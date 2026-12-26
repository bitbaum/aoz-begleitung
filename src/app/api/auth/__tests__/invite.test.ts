/**
 * Tests for POST /api/auth/invite
 *
 * Tests: auth guard, rate limiting, validation, email uniqueness,
 * code generation, successful invite, email send failure
 */

import { NextRequest } from 'next/server'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'

// --- Mocks ---

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth', async () => ({
  getCurrentUser: (...args: unknown[]) => mockGetCurrentUser(...args),
}))

const mockCheckRateLimit = vi.fn()
const mockRecordLoginAttempt = vi.fn()
vi.mock('@/lib/auth/rate-limit', async (importOriginal) => ({
  // Re-export the REAL client-IP reader rather than restating it: a mocked
  // copy is how the spoofable first-hop version survived here after the
  // module was fixed.
  getClientIp: (await importOriginal<typeof import('@/lib/auth/rate-limit')>()).getClientIp,
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  recordLoginAttempt: (...args: unknown[]) => mockRecordLoginAttempt(...args),
}))

const emailConfig = vi.hoisted(() => ({ enabled: true }))
vi.mock('@/lib/email/config', () => ({ EMAIL_CONFIG: emailConfig }))

vi.mock('@/lib/auth/code-generation', async () => ({
  generateStaffCode: vi.fn(() => 'AOZ-GEN001'),
}))

const mockUserFindFirst = vi.fn()
const mockUserInsertReturning = vi.fn()
const mockLoginFindFirst = vi.fn()
const mockUserDelete = vi.fn()
vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<typeof import('@/lib/db')>('@/lib/db')),
  db: {
    query: {
      user: { findFirst: (...args: unknown[]) => mockUserFindFirst(...args) },
      // Addresses belong to logins, not to staff rows.
      sharedAuthUser: { findFirst: (...args: unknown[]) => mockLoginFindFirst(...args) },
    },
    insert: () => ({ values: (v: unknown) => ({ returning: () => mockUserInsertReturning(v) }) }),
    delete: () => ({ where: () => mockUserDelete() }),
  },
}))

const mockAttach = vi.fn()
vi.mock('@/lib/auth/shared/identity', () => ({
  attachInvitedEmail: (...args: unknown[]) => mockAttach(...args),
}))
const mockIssue = vi.fn()
vi.mock('@/lib/auth/claim-invites', () => ({
  issueClaimInvite: (...args: unknown[]) => mockIssue(...args),
  claimPath: (raw: string) => `/claim?token=${raw}`,
}))

const mockSendEmail = vi.fn()
vi.mock('@/lib/email/service', async () => ({
  sendEmail: (...args: unknown[]) => mockSendEmail(...args),
}))

// --- Import after mocks ---
import { POST } from '../invite/route'

// --- Helpers ---

function createJsonRequest(
  body: Record<string, unknown>,
  headers?: Record<string, string>,
): NextRequest {
  return new NextRequest('http://localhost:3001/api/auth/invite', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '10.0.0.1',
      ...headers,
    },
  })
}

const ADMIN_USER = {
  id: 'user-1',
  name: 'Admin',
  role: 'ADMIN' as const,
  scope: 'ALL_DOMAINS' as const,
  isSystemAdmin: true,
}

// --- Tests ---

describe('POST /api/auth/invite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCheckRateLimit.mockReturnValue({ allowed: true })
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    mockUserFindFirst.mockResolvedValue(null) // code not taken
    mockLoginFindFirst.mockResolvedValue(null) // email not taken
    mockUserInsertReturning.mockResolvedValue([
      { id: 'new-1', code: 'AOZ-GEN001', name: 'New Staff' },
    ])
    mockAttach.mockResolvedValue('attached')
    mockIssue.mockResolvedValue({ ok: true, token: 'raw', expiresAt: new Date() })
    mockSendEmail.mockResolvedValue(true)
  })

  // ── Rate limiting ──────────────────────────────────────────────────────────

  test('returns 429 when rate limited', async () => {
    mockCheckRateLimit.mockReturnValue({ allowed: false, retryAfter: 60 })

    const req = createJsonRequest({ email: 'test@aoz.ch', name: 'Test' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(429)
    expect(body.success).toBe(false)
    expect(body.retryAfter).toBe(60)
    expect(mockGetCurrentUser).not.toHaveBeenCalled()
  })

  // Caddy appends the real peer, so the last hop is ours and the leading one
  // is caller-supplied — keying on it handed every request a fresh bucket.
  test('checks the rate limit against the last x-forwarded-for hop', async () => {
    const req = createJsonRequest(
      { email: 'test@aoz.ch', name: 'Test' },
      { 'x-forwarded-for': '203.0.113.5, 10.0.0.1' },
    )
    await POST(req)

    expect(mockCheckRateLimit).toHaveBeenCalledWith('10.0.0.1')
  })

  // ── Auth guard ─────────────────────────────────────────────────────────────

  test('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const req = createJsonRequest({ email: 'new@aoz.ch', name: 'New Staff' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(401)
    expect(body.success).toBe(false)
    expect(body.error).toBe(ERROR_MESSAGES.AUTH_REQUIRED)
    expect(mockRecordLoginAttempt).toHaveBeenCalled()
  })

  test('returns 400 for invalid JSON body', async () => {
    const req = new NextRequest('http://localhost:3001/api/auth/invite', {
      method: 'POST',
      body: 'not json',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '10.0.0.1',
      },
    })

    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(400)
    expect(body.success).toBe(false)
    expect(mockRecordLoginAttempt).toHaveBeenCalled()
  })

  // ── Validation ─────────────────────────────────────────────────────────────

  test('returns 400 when email is missing', async () => {
    const req = createJsonRequest({ name: 'Test' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(400)
    expect(body.success).toBe(false)
    expect(mockRecordLoginAttempt).toHaveBeenCalled()
  })

  test('returns 400 when email is invalid (no @)', async () => {
    const req = createJsonRequest({ email: 'notanemail', name: 'Test' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(400)
    expect(body.success).toBe(false)
    expect(mockRecordLoginAttempt).toHaveBeenCalled()
  })

  test('returns 400 when name is too short', async () => {
    const req = createJsonRequest({ email: 'test@aoz.ch', name: 'X' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(400)
    expect(body.success).toBe(false)
    expect(mockRecordLoginAttempt).toHaveBeenCalled()
  })

  // ── Email uniqueness ───────────────────────────────────────────────────────

  test('returns 409 when email already registered', async () => {
    mockLoginFindFirst.mockResolvedValue({ id: 'existing-1' }) // email already taken

    const req = createJsonRequest({ email: 'existing@aoz.ch', name: 'Duplicate' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(409)
    expect(body.success).toBe(false)
    expect(body.error).toContain('E-Mail')
  })

  // ── Code generation ────────────────────────────────────────────────────────

  test('returns 500 when all code generation attempts fail', async () => {
    // All generated codes collide
    mockUserFindFirst.mockResolvedValue({ id: 'existing' })

    const req = createJsonRequest({ email: 'new@aoz.ch', name: 'New Staff' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body.success).toBe(false)
    expect(body.error).toBe(ERROR_MESSAGES.CODE_GENERATION_ERROR)
  })

  // ── Successful invite ──────────────────────────────────────────────────────

  test('returns 403 when the caller cannot manage users', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'coach-1', name: 'Coach', role: 'JOBCOACH' })

    const req = createJsonRequest({ email: 'new@aoz.ch', name: 'New Staff' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(403)
    expect(body.success).toBe(false)
    expect(mockUserInsertReturning).not.toHaveBeenCalled()
  })

  test('creates user with an explicit role', async () => {
    const req = createJsonRequest({ email: 'new@aoz.ch', name: 'New Staff', role: 'JOBCOACH' })
    const res = await POST(req)

    expect(res.status).toBe(200)
    expect(mockUserInsertReturning).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'JOBCOACH' }),
    )
  })

  test('creates user and sends email on valid invite', async () => {
    const req = createJsonRequest({ email: 'new@aoz.ch', name: 'New Staff' })
    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.success).toBe(true)
    // The record code is internal: nobody signs in with it, so nobody is shown it.
    expect(body.user).not.toHaveProperty('code')
    expect(body.user.name).toBe('New Staff')
    expect(body.user.email).toBe('new@aoz.ch')
    expect(body.emailSent).toBe(true)

    expect(mockUserInsertReturning).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'AOZ-GEN001',
        name: 'New Staff',
        role: 'BETREUUNG',
        active: true,
      }),
    )
    expect(mockAttach).toHaveBeenCalledWith('staff', 'new-1', 'new@aoz.ch')
    // The mail carries the personal link, never the record code.
    const [recipients, , html] = mockSendEmail.mock.calls[0] as [string[], string, string]
    expect(recipients).toEqual(['new@aoz.ch'])
    expect(html).toContain('/claim?token=raw')
    expect(html).not.toContain('AOZ-GEN001')
    expect(body.claimUrl).toMatch(/\/claim\?token=raw$/)
  })

  test('leaves no half-made colleague behind when the address was taken meanwhile', async () => {
    mockAttach.mockResolvedValue('taken')
    const res = await POST(createJsonRequest({ email: 'raced@aoz.ch', name: 'New Staff' }))

    expect(res.status).toBe(409)
    expect(mockUserDelete).toHaveBeenCalledOnce()
    expect(mockSendEmail).not.toHaveBeenCalled()
  })

  test('states the narrowest rights, and refuses the retired all-in-one role', async () => {
    await POST(createJsonRequest({ email: 'new@aoz.ch', name: 'New Staff' }))
    expect(mockUserInsertReturning).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'BETREUUNG', scope: 'OWN_DOMAIN', isSystemAdmin: false }),
    )
    mockUserInsertReturning.mockClear()
    const res = await POST(
      createJsonRequest({ email: 'new@aoz.ch', name: 'New Staff', role: 'ADMIN' }),
    )
    expect(res.status).toBe(400)
    expect(mockUserInsertReturning).not.toHaveBeenCalled()
  })

  test('trims name before storing', async () => {
    const req = createJsonRequest({ email: 'test@aoz.ch', name: '  Padded Name  ' })
    await POST(req)

    expect(mockUserInsertReturning).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Padded Name' }),
    )
  })

  test('does not wait for delivery, and says so when mail is not set up', async () => {
    mockSendEmail.mockResolvedValue(false)
    const invite = async () =>
      (await POST(createJsonRequest({ email: 'new@aoz.ch', name: 'New Staff' }))).json()

    // Failures after the response land in the logs; the link is the fallback.
    expect(await invite()).toMatchObject({ success: true, emailSent: true })

    emailConfig.enabled = false
    expect(await invite()).toMatchObject({ success: true, emailSent: false })
    emailConfig.enabled = true
  })
})
