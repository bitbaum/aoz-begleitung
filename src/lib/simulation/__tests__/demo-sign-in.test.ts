import { POST } from '@/app/api/demo/sign-in/route'

const { callShared } = vi.hoisted(() => ({ callShared: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'unlocked' }) }) }))
vi.mock('@/lib/config/app-url', () => ({ getAppUrl: () => 'https://demo.example' }))
vi.mock('@/lib/auth/shared/bridge', () => ({ callShared }))
vi.mock('@/lib/auth/shared/runtime', () => ({ sharedAuthEnabled: () => true }))
vi.mock('../demo-limit', () => ({ allowDemoSignIn: () => true }))
vi.mock('../demo-ticket', () => ({
  DEMO_CREDENTIAL_PREFIX: 'demo:',
  DEMO_UNLOCK_COOKIE: 'demo-unlock',
  demoEnabled: () => true,
  isUnlocked: () => true,
  signTicket: () => 'synthetic-ticket',
}))

it.each([
  [429, '/demo?error=rate'],
  [400, '/demo?error=persona'],
  [200, '/portal'],
])(
  'reports shared auth status %s without disguising throttling as missing data',
  async (status, path) => {
    callShared.mockResolvedValue({ status, cookies: [] })
    const form = new FormData()
    form.set('persona', 'klient')
    const response = await POST(
      new Request('https://demo.example/api/demo/sign-in', { method: 'POST', body: form }),
    )
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(`https://demo.example${path}`)
  },
)
