import { describe, expect, it } from 'vitest'
import { TEAM_TASK_KINDS, TEAM_TASKS, teamTaskKindsFor } from '@/lib/config/team-tasks'
import { EMPLOYEE_ROLES, type StaffRole } from '@/lib/auth/role-policy'

const own = (role: StaffRole) => ({ role, scope: 'OWN_DOMAIN' as const, isSystemAdmin: false })

describe('what waits on the team reaches somebody', () => {
  it('every kind is on the home of at least one role, or of the leadership alone', () => {
    for (const kind of TEAM_TASK_KINDS) {
      const seenBy = EMPLOYEE_ROLES.filter((role) => teamTaskKindsFor(own(role)).includes(kind))
      // A role is listed for a kind only if it may also act on it.
      expect(seenBy, kind).toEqual(expect.arrayContaining([...TEAM_TASKS[kind].roles]))
      if (kind !== 'complaints') expect(seenBy.length, kind).toBeGreaterThan(0)
    }
  })

  it('complaints reach the administrator and nobody a complaint may be about', () => {
    expect(EMPLOYEE_ROLES.flatMap((role) => teamTaskKindsFor(own(role)))).not.toContain(
      'complaints',
    )
    expect(teamTaskKindsFor({ ...own('BETREUUNG'), scope: 'ALL_DOMAINS' })).not.toContain(
      'complaints',
    )
    expect(
      teamTaskKindsFor({ role: 'BETREUUNG', scope: 'ALL_DOMAINS', isSystemAdmin: true }),
    ).toContain('complaints')
  })
})
