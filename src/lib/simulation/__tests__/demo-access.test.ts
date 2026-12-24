import { mayOpenDemo } from '../demo-access'

const { viewer, unlocked } = vi.hoisted(() => ({ viewer: vi.fn(), unlocked: vi.fn(() => false) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/auth', () => ({ getCurrentUser: viewer }))
vi.mock('../demo-ticket', () => ({ DEMO_UNLOCK_COOKIE: 'demo-unlock', isUnlocked: unlocked }))

const admin = { role: 'ADMIN', isSystemAdmin: true, scope: 'ALL', isSimulated: false }

it.each([
  ['a stranger', null, false],
  ['an administrator, without a code', admin, true],
  ['a demo persona, even the Admin one', { ...admin, isSimulated: true }, false],
  [
    'a colleague without the back office',
    { ...admin, role: 'JOBCOACH', isSystemAdmin: false },
    false,
  ],
])('%s', async (_who, user, allowed) => {
  viewer.mockResolvedValue(user)
  expect(await mayOpenDemo()).toBe(allowed)
})

it('anyone who typed the access code', async () => {
  viewer.mockResolvedValue(null)
  unlocked.mockReturnValueOnce(true)
  expect(await mayOpenDemo()).toBe(true)
})
