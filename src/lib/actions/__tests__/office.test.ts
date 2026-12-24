import type { SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import {
  askPresentationQuestion,
  recordPresentationOpening,
  resetColleagueAccess,
  setColleagueActive,
  updateColleague,
} from '../office'

const mockTarget = vi.fn()
const mockOtherAdmins = vi.fn()
const mockUpdate = vi.fn()
const mockInsert = vi.fn()
const mockLink = vi.fn()

vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: {
    query: {
      user: { findFirst: () => mockTarget() },
      presentationLink: { findFirst: (args: unknown) => mockLink(args) },
    },
    select: () => ({ from: () => ({ where: async () => [{ n: mockOtherAdmins() }] }) }),
    update: () => ({ set: (values: unknown) => ({ where: async () => mockUpdate(values) }) }),
    insert: () => ({ values: async (values: unknown) => mockInsert(values) }),
  },
}))
const mockReset = vi.fn()
vi.mock('@/lib/auth/access-reset', () => ({ resetAccess: (...a: unknown[]) => mockReset(...a) }))
vi.mock('next/cache', async () => ({ revalidatePath: vi.fn() }))
vi.mock('next/headers', async () => ({ headers: async () => new Headers() }))
vi.mock('@/lib/audit', async () => ({ logAudit: vi.fn() }))
vi.mock('@/lib/auth', async () => ({
  requirePermission: vi.fn().mockResolvedValue({ id: 'me', isSystemAdmin: true }),
}))

const ID = 'clh3x9k2v0000qwertyuiop12'
const target = (values = {}) => ({
  id: ID,
  role: 'JOBCOACH',
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
  active: true,
  isSimulated: false,
  ...values,
})
const change = (values = {}) => ({
  id: ID,
  role: 'BETREUUNG',
  scope: 'ALL_DOMAINS',
  isSystemAdmin: false,
  ...values,
})
const sqlOf = (args: unknown) => new PgDialect().sqlToQuery((args as { where: SQL }).where).sql

beforeEach(() => {
  vi.clearAllMocks()
  mockTarget.mockReturnValue(target())
  mockOtherAdmins.mockReturnValue(1)
  mockLink.mockResolvedValue({ id: ID, isSimulated: false })
})

describe('changing a colleague', () => {
  it('saves role, reach and administration', async () => {
    expect(await updateColleague(change())).toEqual({ ok: true })
    expect(mockUpdate).toHaveBeenCalledWith({
      role: 'BETREUUNG',
      scope: 'ALL_DOMAINS',
      isSystemAdmin: false,
    })
  })

  it('never hands out the retired role', async () => {
    expect((await updateColleague(change({ role: 'ADMIN' }))).ok).toBe(false)
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('keeps one person who can administer', async () => {
    mockTarget.mockReturnValue(target({ isSystemAdmin: true }))
    mockOtherAdmins.mockReturnValue(0)
    expect((await updateColleague(change())).ok).toBe(false)
    expect((await setColleagueActive(ID, false)).ok).toBe(false)
    expect(mockUpdate).not.toHaveBeenCalled()

    mockOtherAdmins.mockReturnValue(1)
    expect((await updateColleague(change())).ok).toBe(true)
  })

  it('reaches nobody from the demo world', async () => {
    mockTarget.mockReturnValue(target({ isSimulated: true }))
    expect((await updateColleague(change())).ok).toBe(false)
    expect((await setColleagueActive(ID, false)).ok).toBe(false)
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('ends an access and gives it back', async () => {
    expect((await setColleagueActive(ID, false)).ok).toBe(true)
    expect((await setColleagueActive(ID, true)).ok).toBe(true)
    expect(mockUpdate.mock.calls).toEqual([[{ active: false }], [{ active: true }]])
  })
})

describe('taking an access back', () => {
  it('resets a colleague', async () => {
    expect(await resetColleagueAccess(ID)).toEqual({ ok: true })
    expect(mockReset).toHaveBeenCalledWith('staff', ID)
  })

  it('never the only administrator, never oneself', async () => {
    mockTarget.mockReturnValue(target({ isSystemAdmin: true }))
    mockOtherAdmins.mockReturnValue(0)
    expect((await resetColleagueAccess(ID)).ok).toBe(false)
    expect((await resetColleagueAccess('me')).ok).toBe(false)
    expect(mockReset).not.toHaveBeenCalled()
  })
})

describe('a presentation link, opened by somebody without an account', () => {
  const question = (body: string, email = 'leser@example.org') => {
    const form = new FormData()
    form.set('body', body)
    form.set('email', email)
    return askPresentationQuestion(ID, null, form)
  }

  it('is looked up among the links that still hold', async () => {
    await recordPresentationOpening(ID)
    expect(sqlOf(mockLink.mock.calls[0][0])).toMatch(/"revokedAt" is null/)
    expect(mockUpdate).toHaveBeenCalledTimes(1)
  })

  it('takes no question and counts nothing once it was withdrawn', async () => {
    mockLink.mockResolvedValue(undefined)
    await recordPresentationOpening(ID)
    expect((await question('Was kostet das?')).ok).toBe(false)
    expect(mockUpdate).not.toHaveBeenCalled()
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('writes nothing into the demo', async () => {
    mockLink.mockResolvedValue({ id: ID, isSimulated: true })
    await recordPresentationOpening(ID)
    expect((await question('Was kostet das?')).ok).toBe(false)
    expect(mockUpdate).not.toHaveBeenCalled()
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('stores a question, and stops a flood of them', async () => {
    expect((await question('Was kostet das?')).ok).toBe(true)
    expect(mockInsert).toHaveBeenCalledWith({
      linkId: ID,
      body: 'Was kostet das?',
      email: 'leser@example.org',
    })
    const answers = []
    for (let i = 0; i < 10; i++) answers.push((await question('Noch eine Frage')).ok)
    expect(answers).toContain(false)
  })
})
