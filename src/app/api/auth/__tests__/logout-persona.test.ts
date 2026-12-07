/** A /demo persona signing out goes back to /demo; everybody else to sign-in. */
const mockClear = vi.fn()
const mockUser = vi.fn()
vi.mock('@/lib/auth', async () => ({
  clearSessionCookie: (...a: unknown[]) => mockClear(...a),
  getCurrentUser: () => mockUser(),
}))
vi.mock('@/lib/logger', async () => ({ logger: { errorWithCause: vi.fn() } }))

import { POST } from '../logout/route'

it('sends a persona back to /demo', async () => {
  mockUser.mockResolvedValue({ id: 'sim', isSimulated: true })
  expect((await (await POST()).json()).next).toBe('/demo')
})

it('sends a real person to sign-in', async () => {
  mockUser.mockResolvedValue({ id: 'real', isSimulated: false })
  expect((await (await POST()).json()).next).toBe('/login')
  mockUser.mockResolvedValue(null)
  expect((await (await POST()).json()).next).toBe('/login')
})
