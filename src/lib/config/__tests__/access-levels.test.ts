import { ACCESS_LEVEL_IDS, ACCESS_LEVELS, accessLevelOf } from '../access-levels'
import { WIDEST_CAPABILITIES, hasPermission } from '@/lib/auth/role-policy'
import { CARE_ROLES, canStaffWorkDomain } from '../care'

describe('the classes of staff account', () => {
  it('reads back exactly what was chosen', () => {
    for (const id of ACCESS_LEVEL_IDS) expect(accessLevelOf(ACCESS_LEVELS[id])).toBe(id)
  })

  it('has one class that can do the work of every desk and run the product', () => {
    const { scope, isSystemAdmin } = ACCESS_LEVELS.ADMINISTRATION
    expect({ scope, isSystemAdmin }).toEqual({
      scope: WIDEST_CAPABILITIES.scope,
      isSystemAdmin: WIDEST_CAPABILITIES.isSystemAdmin,
    })
    const person = { role: 'BETREUUNG', scope, isSystemAdmin } as const
    expect(hasPermission(person, 'users:manage')).toBe(true)
    for (const desk of CARE_ROLES) expect(canStaffWorkDomain(person, desk), desk).toBe(true)
  })

  it('never hands out the administration with "all areas"', () => {
    const { scope, isSystemAdmin } = ACCESS_LEVELS.ALL_AREAS
    expect(hasPermission({ role: 'BETREUUNG', scope, isSystemAdmin }, 'users:manage')).toBe(false)
  })
})
