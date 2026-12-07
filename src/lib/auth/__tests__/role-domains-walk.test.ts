/**
 * The demo exists to show that every role sees ONLY its own domain — and an
 * admin everything. This walks ROLE_PERMISSIONS itself, so a permission slipped
 * into the wrong list fails here before a persona ever shows it.
 *
 * INSPEKTION and TANDEM arrive with other streams of the same release; they are
 * named by string and their checks run once the roles exist.
 */
import {
  ALL_PERMISSIONS,
  ROLE_PERMISSIONS,
  SIMULATED_WITHHELD,
  SYSTEM_ADMIN_PERMISSIONS,
  WIDEST_CAPABILITIES,
  hasPermission,
  type StaffCapabilities,
  type StaffRole,
} from '../role-policy'

const permissionsOf = (role: string): readonly string[] | undefined =>
  (ROLE_PERMISSIONS as Record<string, readonly string[]>)[role]

const subject = (role: string): StaffCapabilities => ({
  role: role as StaffRole,
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
})

const HOUSING_VERBS = /^(housing|placements|maintenance):/
const CAREER_VERBS = /^documents:/

describe('every role sees only its own domain', () => {
  it('JOBCOACH holds no housing, placement or maintenance permission', () => {
    const held = permissionsOf('JOBCOACH')!.filter((p) => HOUSING_VERBS.test(p))
    expect(held).toEqual([])
    expect(hasPermission(subject('JOBCOACH'), 'housing:read')).toBe(false)
    expect(hasPermission(subject('JOBCOACH'), 'placements:read')).toBe(false)
  })

  it('LIEGENSCHAFTEN holds no career or CV permission', () => {
    const held = permissionsOf('LIEGENSCHAFTEN')!.filter((p) => CAREER_VERBS.test(p))
    expect(held).toEqual([])
    expect(hasPermission(subject('LIEGENSCHAFTEN'), 'documents:read')).toBe(false)
  })

  it('no role grants a system permission', () => {
    for (const [role, permissions] of Object.entries(ROLE_PERMISSIONS)) {
      for (const system of SYSTEM_ADMIN_PERMISSIONS) {
        expect({ role, holds: (permissions as readonly string[]).includes(system) }).toEqual({
          role,
          holds: false,
        })
      }
    }
  })

  /** The narrow roles may hold nothing that reads a person's file or changes the stock. */
  const SENSITIVE = [
    'messages:read',
    'clientFacts:read',
    'documents:read',
    'documents:write',
    'residents:write',
    'placements:write',
    'incidents:write',
    'surveys:write',
    'governance:confirm',
  ]

  it.each([['INSPEKTION'], ['TANDEM']])(
    '%s (once the role exists) holds only narrow permissions',
    (role) => {
      const permissions = permissionsOf(role)
      if (!permissions) return // not merged yet: nothing to walk
      expect(permissions.filter((p) => SENSITIVE.includes(p))).toEqual([])
      expect(permissions.length).toBeLessThanOrEqual(8)
      if (role === 'INSPEKTION') {
        expect(permissions.filter((p) => CAREER_VERBS.test(p))).toEqual([])
      }
      if (role === 'TANDEM') {
        expect(permissions.filter((p) => HOUSING_VERBS.test(p))).toEqual([])
      }
    },
  )
})

describe('an admin sees everything', () => {
  it('isSystemAdmin holds every permission the product knows', () => {
    for (const permission of ALL_PERMISSIONS) {
      expect({ permission, held: hasPermission(WIDEST_CAPABILITIES, permission) }).toEqual({
        permission,
        held: true,
      })
    }
  })

  it('the Admin PERSONA sees everything but never configures the real organisation', () => {
    const persona = { ...WIDEST_CAPABILITIES, isSimulated: true }
    for (const permission of ALL_PERMISSIONS) {
      const expected = !SIMULATED_WITHHELD.includes(permission)
      expect({ permission, held: hasPermission(persona, permission) }).toEqual({
        permission,
        held: expected,
      })
    }
    expect(hasPermission(persona, 'users:manage')).toBe(false)
    expect(hasPermission(persona, 'residents:read')).toBe(true)
  })
})
