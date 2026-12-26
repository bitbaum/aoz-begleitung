/** Signing out ends the session; a /demo persona goes back to /demo. */
const mockEnd = vi.fn()
const mockUser = vi.fn()
vi.mock('@/lib/auth', () => ({ getCurrentUser: () => mockUser() }))
vi.mock('@/lib/auth/shared/session', () => ({ endSharedSession: () => mockEnd() }))
vi.mock('@/lib/logger', () => ({ logger: { errorWithCause: vi.fn() } }))

import { POST } from '../logout/route'

beforeEach(() => vi.clearAllMocks())

it('sends a persona back to /demo', async () => {
  mockUser.mockResolvedValue({ id: 'sim', isSimulated: true })
  expect((await (await POST()).json()).next).toBe('/demo')
  expect(mockEnd).toHaveBeenCalledOnce()
})

it('sends a real person, or nobody, to sign-in', async () => {
  mockUser.mockResolvedValue({ id: 'real', isSimulated: false })
  expect((await (await POST()).json()).next).toBe('/login')
  mockUser.mockResolvedValue(null)
  expect((await (await POST()).json()).next).toBe('/login')
  expect(mockEnd).toHaveBeenCalledTimes(2)
})

it('says so when the session could not be ended', async () => {
  mockEnd.mockRejectedValueOnce(new Error('database down'))
  const response = await POST()
  expect(response.status).toBe(500)
  expect((await response.json()).success).toBe(false)
})
