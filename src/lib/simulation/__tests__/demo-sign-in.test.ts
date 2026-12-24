import { POST } from '@/app/api/demo/sign-in/route'

const { signInAsPersona, unlocked, allowed } = vi.hoisted(() => ({
  signInAsPersona: vi.fn(),
  unlocked: vi.fn(() => true),
  allowed: vi.fn(() => true),
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'unlocked' }) }) }))
vi.mock('@/lib/config/app-url', () => ({ getAppUrl: () => 'https://demo.example' }))
vi.mock('@/lib/auth/shared/bridge', () => ({ signInAsPersona }))
vi.mock('@/lib/auth/shared/runtime', () => ({ sharedAuthEnabled: () => true }))
vi.mock('../demo-limit', () => ({ allowDemoSignIn: allowed }))
vi.mock('../demo-ticket', () => ({
  DEMO_UNLOCK_COOKIE: 'demo-unlock',
  demoEnabled: () => true,
  isUnlocked: unlocked,
}))

function become(persona: string) {
  const form = new FormData()
  form.set('persona', persona)
  return POST(new Request('https://demo.example/api/demo/sign-in', { method: 'POST', body: form }))
}

beforeEach(() => signInAsPersona.mockReset().mockResolvedValue({ status: 200, cookies: [] }))

it.each([
  [401, '/demo?error=persona'],
  [503, '/demo?error=persona'],
  [200, '/portal'],
])('an answer of %s lands on %s', async (status, path) => {
  signInAsPersona.mockResolvedValue({ status, cookies: [] })
  const response = await become('klient')
  expect(response.status).toBe(303)
  expect(response.headers.get('location')).toBe(`https://demo.example${path}`)
})

// This route skips the shared guessing limit, so its own two gates carry the weight.
it('signs nobody in without the access code, or past its own limit', async () => {
  unlocked.mockReturnValueOnce(false)
  expect((await become('klient')).headers.get('location')).toBe('https://demo.example/demo')
  allowed.mockReturnValueOnce(false)
  expect((await become('klient')).headers.get('location')).toBe(
    'https://demo.example/demo?error=rate',
  )
  expect((await become('somebody-real')).headers.get('location')).toBe('https://demo.example/demo')
  expect(signInAsPersona).not.toHaveBeenCalled()
})
