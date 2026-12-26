/** POST /api/portal/logout ends the session, then leads on. */
const order: string[] = []
const mockRedirect = vi.fn((to: string) => {
  order.push(`redirect ${to}`)
  throw new Error('NEXT_REDIRECT')
})
vi.mock('next/navigation', () => ({ redirect: (to: string) => mockRedirect(to) }))

const mockIdentities = vi.fn()
vi.mock('@/lib/auth/shared/session', () => ({
  endSharedSession: async () => order.push('session ended'),
  getSharedIdentities: () => mockIdentities(),
}))

import { POST } from '../logout/route'

beforeEach(() => {
  order.length = 0
})

test.each([
  ['a client goes back to /portal', { isSimulated: false }, '/portal'],
  ['a persona goes back to /demo', { isSimulated: true }, '/demo'],
  ['somebody whose session is gone goes to /portal', null, '/portal'],
])('%s, after the session has ended', async (_name, resident, to) => {
  mockIdentities.mockResolvedValue({ staff: null, resident })
  await expect(POST()).rejects.toThrow('NEXT_REDIRECT')
  expect(order).toEqual(['session ended', `redirect ${to}`])
})
