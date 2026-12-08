import { describe, expect, it } from 'vitest'
import { EMPLOYEE_ROLES, type StaffCapabilities, type StaffRole } from '@/lib/auth/role-policy'
import { clientMayDeleteDocument, documentVisibleToStaff, staffCareerAccess } from '../access'

const own = (role: StaffRole): StaffCapabilities => ({
  role,
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
})
const SHARED = { shareWithCoaches: true }
const WITHHELD = { shareWithCoaches: false }

describe('who sees a client career', () => {
  it.each(['JOBCOACH', 'BETREUUNG', 'SOZIALARBEIT', 'FREIWILLIGENARBEIT', 'ADMIN'] as const)(
    '%s sees the support level and, when shared, the profile',
    (role) => {
      expect(staffCareerAccess(own(role), SHARED)).toMatchObject({
        supportLevel: true,
        profile: true,
      })
    },
  )

  it('Liegenschaften sees nothing of it — running a building is no reason', () => {
    expect(staffCareerAccess(own('LIEGENSCHAFTEN'), SHARED)).toEqual({
      supportLevel: false,
      profile: false,
      cvFiles: false,
    })
  })

  it('withheld consent hides profile and CV files but never the support level', () => {
    // Colleagues only: the external roles (inspector, volunteer) never read a career.
    for (const role of EMPLOYEE_ROLES.filter((r) => r !== 'LIEGENSCHAFTEN')) {
      const access = staffCareerAccess(own(role), WITHHELD)
      expect({ role, ...access }).toEqual({
        role,
        supportLevel: true,
        profile: false,
        cvFiles: false,
      })
    }
  })

  it('CV files need documents:read: Betreuung without all domains does not get them', () => {
    expect(staffCareerAccess(own('BETREUUNG'), SHARED).cvFiles).toBe(false)
    expect(staffCareerAccess(own('JOBCOACH'), SHARED).cvFiles).toBe(true)
    expect(
      staffCareerAccess({ role: 'BETREUUNG', scope: 'ALL_DOMAINS', isSystemAdmin: false }, SHARED)
        .cvFiles,
    ).toBe(true)
  })

  it('no profile row means the default (shared) consent', () => {
    expect(staffCareerAccess(own('JOBCOACH'), null).profile).toBe(true)
  })
})

describe('documents under the consent setting', () => {
  it('only a CV the client uploaded can be withheld', () => {
    const clientCv = { category: 'CV', uploadedByKind: 'RESIDENT' as const }
    expect(documentVisibleToStaff(clientCv, WITHHELD)).toBe(false)
    expect(documentVisibleToStaff(clientCv, SHARED)).toBe(true)
    expect(documentVisibleToStaff(clientCv, null)).toBe(true)
    expect(documentVisibleToStaff({ category: 'CV', uploadedByKind: 'STAFF' }, WITHHELD)).toBe(true)
    expect(
      documentVisibleToStaff({ category: 'CERTIFICATE', uploadedByKind: 'RESIDENT' }, WITHHELD),
    ).toBe(true)
  })

  it('a client deletes only what they uploaded, on their own file', () => {
    expect(clientMayDeleteDocument({ residentId: 'r1', uploadedByKind: 'RESIDENT' }, 'r1')).toBe(
      true,
    )
    expect(clientMayDeleteDocument({ residentId: 'r1', uploadedByKind: 'STAFF' }, 'r1')).toBe(false)
    expect(clientMayDeleteDocument({ residentId: 'r2', uploadedByKind: 'RESIDENT' }, 'r1')).toBe(
      false,
    )
  })
})
