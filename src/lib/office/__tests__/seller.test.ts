import type { AuthUser } from '@/lib/auth'
import { officeFor } from '../office'
import { isSeller } from '../seller'

const { address } = vi.hoisted(() => ({ address: vi.fn() }))
vi.mock('@/lib/notifications/recipients', () => ({ accountEmailFor: address }))

const admin = {
  id: 'a',
  name: 'A',
  role: 'BETREUUNG',
  scope: 'ALL_DOMAINS',
  isSystemAdmin: true,
  isSimulated: false,
} as unknown as AuthUser

afterEach(() => vi.unstubAllEnvs())

it('with sellers named, only a confirmed address on the list is one', async () => {
  vi.stubEnv('OWNER_EMAILS', 'Seller@example.test, other@example.test')
  address.mockResolvedValueOnce('seller@example.test')
  expect(await isSeller(admin)).toBe(true)
  address.mockResolvedValueOnce('leitung@example.test')
  expect(await isSeller(admin)).toBe(false)
  address.mockResolvedValueOnce(null)
  expect(await isSeller(admin)).toBe(false)
})

it('never a demo persona, never a colleague without the back office', async () => {
  vi.stubEnv('OWNER_EMAILS', '')
  expect(await isSeller({ ...admin, isSimulated: true })).toBe(false)
  expect(await isSeller({ ...admin, isSystemAdmin: false, scope: 'OWN_DOMAIN' })).toBe(false)
})

it('the customer screen exists for the seller alone', () => {
  const ids = (seller: boolean) => officeFor(seller).screens.map((screen) => screen.id)
  expect(ids(true)).toContain('growth')
  expect(ids(false)).not.toContain('growth')
  expect(ids(false)).toContain('presentations')
})
