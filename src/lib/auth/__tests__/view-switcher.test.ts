import { selectViewableColleagues, viewSwitcherAccess } from '../view-switcher'

const admin = { role: 'ADMIN', scope: 'ALL_DOMAINS', isSystemAdmin: true } as const
const jobcoach = { role: 'JOBCOACH', scope: 'OWN_DOMAIN', isSystemAdmin: false } as const
const teamlead = { role: 'BETREUUNG', scope: 'ALL_DOMAINS', isSystemAdmin: false } as const
const simulatedAdmin = { ...admin, isSimulated: true } as const

const base = {
  hasStaffAccess: true,
  hasPortalAccess: false,
  current: 'staff',
  demoEnabled: false,
} as const

describe('viewSwitcherAccess: who sees which section', () => {
  it('lets a system administrator open colleague views', () => {
    expect(viewSwitcherAccess({ ...base, user: admin }).colleagues).toBe(true)
  })

  it('NEVER lets a Jobcoach see the colleague list', () => {
    expect(viewSwitcherAccess({ ...base, user: jobcoach }).colleagues).toBe(false)
  })

  it('does not let a wide-scope care role (not a system admin) see it either', () => {
    expect(viewSwitcherAccess({ ...base, user: teamlead }).colleagues).toBe(false)
  })

  it('never lists real colleagues for a simulated persona, admin or not', () => {
    expect(viewSwitcherAccess({ ...base, user: simulatedAdmin }).colleagues).toBe(false)
  })

  it('offers the two views only to an account holding both', () => {
    expect(viewSwitcherAccess({ ...base, user: jobcoach }).views).toBeNull()
    const both = viewSwitcherAccess({ ...base, user: jobcoach, hasPortalAccess: true })
    expect(both.views).toEqual({ staff: true, portal: true, current: 'staff' })
    const fromPortal = viewSwitcherAccess({
      user: null,
      hasStaffAccess: true,
      hasPortalAccess: true,
      current: 'portal',
      demoEnabled: false,
    })
    expect(fromPortal.views?.current).toBe('portal')
    expect(fromPortal.colleagues).toBe(false)
  })

  it('a client without a staff session sees no switcher', () => {
    const access = viewSwitcherAccess({
      user: null,
      hasStaffAccess: false,
      hasPortalAccess: true,
      current: 'portal',
      demoEnabled: true,
    })
    expect(access).toEqual({ views: null, colleagues: false, back: false, demo: false })
  })

  it('while viewing as someone else: only the way back', () => {
    const access = viewSwitcherAccess({
      ...base,
      user: { ...admin, impersonatorId: 'adm-1' },
      hasPortalAccess: true,
      demoEnabled: true,
    })
    expect(access).toEqual({ views: null, colleagues: false, back: true, demo: false })
  })

  it('shows the demo link to administrators only, and only when /demo is configured', () => {
    expect(viewSwitcherAccess({ ...base, user: admin, demoEnabled: true }).demo).toBe(true)
    expect(viewSwitcherAccess({ ...base, user: admin, demoEnabled: false }).demo).toBe(false)
    expect(viewSwitcherAccess({ ...base, user: jobcoach, demoEnabled: true }).demo).toBe(false)
  })
})

describe('selectViewableColleagues', () => {
  const row = (id: string, name: string, role: string, extra = {}) => ({
    id,
    name,
    role,
    active: true,
    isSimulated: false,
    ...extra,
  })
  const rows = [
    row('me', 'Ada', 'ADMIN'),
    row('a', 'Zora', 'JOBCOACH'),
    row('b', 'Bea', 'BETREUUNG'),
    row('c', 'Cleo', 'JOBCOACH', { active: false }),
    row('d', 'Dan', 'TANDEM'),
    row('e', 'Demo Dora', 'BETREUUNG', { isSimulated: true }),
  ]

  it('lists active real colleagues, not me, not volunteers, not simulated people', () => {
    expect(selectViewableColleagues(rows, { id: 'me' }).map((c) => c.id)).toEqual(['b', 'a'])
  })

  it('a simulated caller sees only the simulated world', () => {
    expect(selectViewableColleagues(rows, { id: 'x', isSimulated: true }).map((c) => c.id)).toEqual(
      ['e'],
    )
  })
})
