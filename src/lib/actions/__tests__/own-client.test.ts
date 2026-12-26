import { openOwnClientSide } from '../own-client'

const mocks = vi.hoisted(() => ({
  me: { id: 'staff-1', name: 'Anna Start' } as Record<string, unknown>,
  account: vi.fn(),
  open: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({ requirePermission: vi.fn(async () => mocks.me) }))
vi.mock('@/lib/auth/shared/runtime', () => ({ sharedAuthEnabled: () => true }))
vi.mock('@/lib/auth/shared/session', () => ({ getOwnAccount: mocks.account }))
vi.mock('@/lib/auth/shared/own-client', () => ({ ensureOwnClientSide: mocks.open }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`)
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.me = { id: 'staff-1', name: 'Anna Start' }
  mocks.account.mockResolvedValue({ sharedUserId: 'login-1' })
  mocks.open.mockResolvedValue(undefined)
})

it('opens the client side of the same sign-in and goes there', async () => {
  await expect(openOwnClientSide()).rejects.toThrow('redirect:/portal')
  expect(mocks.open).toHaveBeenCalledWith('login-1', 'Anna Start', 'staff-1')
})

it('says so when it could not be opened', async () => {
  mocks.open.mockRejectedValue(new Error('taken'))
  expect((await openOwnClientSide()).success).toBe(false)
})

it.each([{ impersonatorId: 'staff-2' }, { isSimulated: true }])(
  'refuses a borrowed view and a demo persona: %o',
  async (extra) => {
    mocks.me = { ...mocks.me, ...extra }
    expect((await openOwnClientSide()).success).toBe(false)
    expect(mocks.open).not.toHaveBeenCalled()
  },
)
