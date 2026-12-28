import { describe, expect, it, vi } from 'vitest'
import {
  ROLE_PERMISSIONS,
  STAFF_ROLES,
  hasPermission,
  type StaffRole,
} from '@/lib/auth/role-policy'
import { BRANDS } from '../brand'
import { DESKS, divisionOf, worksAs } from '../desks'
import { REGIONS } from '../regions'
import { eligibilityLabel } from '../work-permits'

const colleague = (role: StaffRole) =>
  ({ role, scope: 'OWN_DOMAIN', isSystemAdmin: false }) as const

describe('the division of work', () => {
  it('leaves every role exactly its own work at the default operator', () => {
    for (const role of STAFF_ROLES) expect(worksAs(role)).toEqual([role])
    for (const role of STAFF_ROLES) {
      const own = ROLE_PERMISSIONS[role] as readonly string[]
      expect(own.filter((permission) => !hasPermission(colleague(role), permission))).toEqual([])
    }
  })

  it.each(Object.values(BRANDS).map((brand) => [brand.id, brand] as const))(
    '%s: every kind of work is done by a job that exists',
    (_id, brand) => {
      const division = divisionOf(brand)
      for (const desk of DESKS) {
        // Covered by a role that is itself covered would be nobody.
        expect({ desk, exists: division.isOwnJob(division.holderOf(desk)) }).toEqual({
          desk,
          exists: true,
        })
        expect(division.titleOf(desk)).toBeTruthy()
        expect(division.workOf(desk)).toBeTruthy()
      }
    },
  )
})

describe('an organisation that divides the work differently', () => {
  async function there() {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_BRAND', 'beispiel')
    try {
      const [policy, care, roles, tasks, labels, permits, personas] = await Promise.all([
        import('@/lib/auth/role-policy'),
        import('../care'),
        import('../roles'),
        import('../team-tasks'),
        import('@/lib/constants/labels/auth'),
        import('../work-permits'),
        import('@/lib/simulation/personas'),
      ])
      return { policy, care, roles, tasks, labels, permits, personas }
    } finally {
      vi.unstubAllEnvs()
    }
  }

  it('gives the covering role the permissions, the seat and the day, and nobody else', async () => {
    const { policy, care, roles, tasks } = await there()
    const caseworker = colleague('SOZIALARBEIT')
    for (const permission of ROLE_PERMISSIONS.JOBCOACH) {
      expect(policy.hasPermission(caseworker, permission)).toBe(true)
    }
    expect(care.seatsOfRole('SOZIALARBEIT')).toEqual(['SOCIAL', 'JOB'])
    expect(care.STAFF_ROLE_CARE_DOMAIN.SOZIALARBEIT).toBe('SOCIAL')
    expect(care.canWriteCareDomain(caseworker, 'JOB')).toBe(true)
    expect(care.canWriteCareDomain(caseworker, 'VOLUNTEERING')).toBe(false)
    expect(roles.caseloadQueueFor('SOZIALARBEIT')).toBe('job')
    expect(roles.deskFor('SOZIALARBEIT').sections).toContain('applications')
    expect(tasks.teamTaskKindsFor(caseworker)).toContain('drafts')

    // The buildings cover nothing, so they gain nothing.
    const caretaker = colleague('LIEGENSCHAFTEN')
    const gained = policy.ALL_PERMISSIONS.filter(
      (permission) =>
        policy.hasPermission(caretaker, permission) &&
        !(ROLE_PERMISSIONS.LIEGENSCHAFTEN as readonly string[]).includes(permission),
    )
    expect(gained).toEqual([])
    // What only an administrator or an outsider holds is never covered.
    for (const permission of [
      ...policy.SYSTEM_ADMIN_PERMISSIONS,
      ...policy.COMPLAINT_PERMISSIONS,
      ...policy.CONTRACTOR_PERMISSIONS,
      'tandem:own',
    ]) {
      expect(policy.hasPermission(caseworker, permission)).toBe(false)
    }
  })

  it('invites to, shows and names only the jobs that exist', async () => {
    const { policy, care, labels, personas } = await there()
    expect(policy.ASSIGNABLE_STAFF_ROLES).toEqual(['BETREUUNG', 'SOZIALARBEIT', 'LIEGENSCHAFTEN'])
    expect(labels.ROLE_LABELS.JOBCOACH).toBe('Suivi social')
    expect(care.CARE_ROLE_LABELS.JOB).toBe('Insertion professionnelle')
    expect(personas.DEMO_PERSONAS.map(({ key }) => key)).not.toContain('jobcoach')
  })

  it('links only what is true there', async () => {
    const { permits } = await there()
    expect(permits.OFFICIAL_PERMIT_SOURCES.map(({ id }) => id)).toEqual(['sem'])
  })
})

describe('a canton nobody has read up on', () => {
  const listing = (kind: string) => ({ kind, hoursPerWeek: 4, permitRequirement: 'NONE' })

  it('says only what holds in all of Switzerland, and to ask for the rest', () => {
    const { schweiz } = REGIONS
    expect(eligibilityLabel(listing('EMPLOYMENT'), 'B', schweiz)).toBe('NOTIFICATION')
    expect(eligibilityLabel(listing('EMPLOYMENT'), 'C', schweiz)).toBe('NO_RESTRICTION')
    for (const [kind, letter] of [
      ['EMPLOYMENT', 'N'],
      ['VOLUNTEERING', 'N'],
      ['VOLUNTEERING', 'B'],
      ['OCCUPATION_PROGRAMME', 'B'],
      ['OCCUPATION_PROGRAMME', null],
    ] as const) {
      expect(eligibilityLabel(listing(kind), letter, schweiz)).toBe('CHECK_FIRST')
    }
  })
})
