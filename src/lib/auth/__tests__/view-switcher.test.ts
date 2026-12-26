import { viewSwitcherAccess } from '../view-switcher'

const admin = { role: 'ADMIN', scope: 'ALL_DOMAINS', isSystemAdmin: true } as const
const jobcoach = { role: 'JOBCOACH', scope: 'OWN_DOMAIN', isSystemAdmin: false } as const
const teamlead = { role: 'BETREUUNG', scope: 'ALL_DOMAINS', isSystemAdmin: false } as const
const simulatedAdmin = { ...admin, isSimulated: true } as const

const base = {
  visiting: false,
  hasStaffAccess: true,
  hasPortalAccess: false,
  current: 'staff',
  demoEnabled: false,
} as const

describe('viewSwitcherAccess: who sees which section', () => {
  it('offers the two views only to an account holding both', () => {
    expect(viewSwitcherAccess({ ...base, user: jobcoach }).views).toBeNull()
    const both = viewSwitcherAccess({ ...base, user: jobcoach, hasPortalAccess: true })
    expect(both.views).toEqual({ staff: true, portal: true, current: 'staff' })
    const fromPortal = viewSwitcherAccess({
      user: null,
      visiting: false,
      hasStaffAccess: true,
      hasPortalAccess: true,
      current: 'portal',
      demoEnabled: false,
    })
    expect(fromPortal.views?.current).toBe('portal')
  })

  it('a client without a staff session sees no switcher', () => {
    const access = viewSwitcherAccess({
      user: null,
      visiting: false,
      hasStaffAccess: false,
      hasPortalAccess: true,
      current: 'portal',
      demoEnabled: true,
    })
    expect(access).toEqual({ views: null, back: false, demo: false })
  })

  it('while viewing as someone else: only the way back', () => {
    const access = viewSwitcherAccess({
      ...base,
      user: { ...admin, impersonatorId: 'adm-1' },
      hasPortalAccess: true,
      demoEnabled: true,
    })
    expect(access).toEqual({ views: null, back: true, demo: false })
  })

  it('shows the demo link to administrators only, and only when /demo is configured', () => {
    expect(viewSwitcherAccess({ ...base, user: admin, demoEnabled: true }).demo).toBe(true)
    expect(viewSwitcherAccess({ ...base, user: admin, demoEnabled: false }).demo).toBe(false)
    expect(viewSwitcherAccess({ ...base, user: jobcoach, demoEnabled: true }).demo).toBe(false)
  })
  it("as a demo persona opened from one's own account: only the way back", () => {
    const access = viewSwitcherAccess({
      ...base,
      user: simulatedAdmin,
      visiting: true,
      demoEnabled: true,
    })
    expect(access).toEqual({ views: null, back: true, demo: false })
  })

  it('a visitor who came with the demo password has nothing to go back to', () => {
    const access = viewSwitcherAccess({ ...base, user: simulatedAdmin, demoEnabled: true })
    expect(access).toEqual({ views: null, back: false, demo: false })
  })
})
