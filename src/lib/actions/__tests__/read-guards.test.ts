import { requireStaffOrSelf, requireStaffReader } from '../read-guards'

const mockUser = vi.fn()
const mockResident = vi.fn()
vi.mock('@/lib/auth', async () => ({ getCurrentUser: () => mockUser() }))
vi.mock('@/lib/portal-auth', async () => ({ getPortalResident: () => mockResident() }))

beforeEach(() => {
  mockUser.mockResolvedValue(null)
  mockResident.mockResolvedValue(null)
})

describe('who may read what the team knows about a person', () => {
  it('lets a colleague through', async () => {
    mockUser.mockResolvedValue({ id: 's1', role: 'SOZIALARBEIT' })

    await expect(requireStaffReader()).resolves.toMatchObject({ id: 's1' })
    await expect(requireStaffOrSelf('r1')).resolves.toBeUndefined()
  })

  it.each(['INSPEKTION', 'TANDEM'])('refuses the outside account %s', async (role) => {
    mockUser.mockResolvedValue({ id: 'x1', role })

    await expect(requireStaffReader()).rejects.toThrow()
    await expect(requireStaffOrSelf('r1')).rejects.toThrow()
  })

  it('lets a client read about themselves and nobody else', async () => {
    mockResident.mockResolvedValue({ id: 'r1', code: 'KL-1' })

    await expect(requireStaffOrSelf('r1')).resolves.toBeUndefined()
    await expect(requireStaffOrSelf('r2')).rejects.toThrow()
  })

  it('refuses everybody who is not signed in', async () => {
    await expect(requireStaffReader()).rejects.toThrow()
  })
})
