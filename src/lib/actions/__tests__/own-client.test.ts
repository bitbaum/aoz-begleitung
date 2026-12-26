import { openOwnClientSide } from '../own-client'

const mocks = vi.hoisted(() => ({
  me: { id: 'staff-1', name: 'Anna Start' } as Record<string, unknown>,
  identity: vi.fn(),
  values: vi.fn(),
  remove: vi.fn(),
  link: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({ requirePermission: vi.fn(async () => mocks.me) }))
vi.mock('@/lib/auth/shared/runtime', () => ({ sharedAuthEnabled: () => true }))
vi.mock('@/lib/auth/shared/identity', () => ({ linkIdentity: mocks.link }))
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`)
  },
}))
vi.mock('@/lib/db', async () => ({
  ...(await import('@/lib/db/schema')),
  db: {
    query: { accountIdentity: { findFirst: mocks.identity } },
    insert: () => ({
      values: (row: unknown) => {
        mocks.values(row)
        return { returning: async () => [{ id: 'client-1' }] }
      },
    }),
    delete: () => ({ where: mocks.remove }),
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.me = { id: 'staff-1', name: 'Anna Start' }
  mocks.identity.mockResolvedValue({ sharedUserId: 'login-1', residentId: null })
  mocks.link.mockResolvedValue(undefined)
})

it('opens a real client file on the same sign-in', async () => {
  await expect(openOwnClientSide()).rejects.toThrow('redirect:/portal')
  expect(mocks.values).toHaveBeenCalledWith(
    expect.objectContaining({ displayName: 'Anna Start', isSimulated: false }),
  )
  expect(mocks.link).toHaveBeenCalledWith('resident', 'client-1', 'login-1')
})

it('goes to the client side that already exists instead of opening a second', async () => {
  mocks.identity.mockResolvedValue({ sharedUserId: 'login-1', residentId: 'client-0' })
  await expect(openOwnClientSide()).rejects.toThrow('redirect:/portal')
  expect(mocks.values).not.toHaveBeenCalled()
})

it('leaves no ownerless file behind when linking fails', async () => {
  mocks.link.mockRejectedValue(new Error('taken'))
  expect((await openOwnClientSide()).success).toBe(false)
  expect(mocks.remove).toHaveBeenCalledOnce()
})

it.each([{ impersonatorId: 'staff-2' }, { isSimulated: true }])(
  'refuses a borrowed view and a demo persona: %o',
  async (extra) => {
    mocks.me = { ...mocks.me, ...extra }
    expect((await openOwnClientSide()).success).toBe(false)
    expect(mocks.values).not.toHaveBeenCalled()
  },
)
