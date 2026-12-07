import { describe, expect, it } from 'vitest'
import { staffRole } from '@/lib/db'
import {
  ASSIGNABLE_STAFF_ROLES,
  CONTRACTOR_ROLE,
  NARROWEST_CAPABILITIES,
  ROLE_PERMISSIONS,
  STAFF_ROLES,
  hasPermission,
  type StaffRole,
} from '@/lib/auth/role-policy'
import { visibleMegaMenuGroups, visibleSystemLinks } from '@/lib/config/navigation'
import { ROLE_LABELS } from '@/lib/constants/labels'
import { STAFF_DESKS } from '@/lib/config/roles'

const caps = (
  role: StaffRole,
  extra: { scope?: 'OWN_DOMAIN' | 'ALL_DOMAINS'; isSystemAdmin?: boolean } = {},
) => ({
  role,
  scope: extra.scope ?? ('OWN_DOMAIN' as const),
  isSystemAdmin: extra.isSystemAdmin ?? false,
})

const EVERY_PERMISSION = Array.from(
  new Set([
    ...Object.values(ROLE_PERMISSIONS).flat(),
    'users:manage',
    'system:configure',
    'import:write',
    'complaints:read',
    'complaints:respond',
    'inspections:assigned',
  ]),
) as string[]

describe('the inspector role (external contractors)', () => {
  it('is a real enum value with a label and an (empty) desk', () => {
    expect(staffRole.enumValues).toContain(CONTRACTOR_ROLE)
    expect(STAFF_ROLES).toContain(CONTRACTOR_ROLE)
    expect(ROLE_LABELS[CONTRACTOR_ROLE]).toBe('Inspektion')
    expect(STAFF_DESKS[CONTRACTOR_ROLE].sections).toEqual([])
  })

  it('is not offered on the team invite form', () => {
    expect(ASSIGNABLE_STAFF_ROLES).not.toContain(CONTRACTOR_ROLE)
  })

  it.each([
    ['own domain', {}],
    ['all domains', { scope: 'ALL_DOMAINS' as const }],
    ['system admin', { isSystemAdmin: true }],
  ])('holds exactly inspections:assigned — %s', (_label, extra) => {
    const held = EVERY_PERMISSION.filter((p) => hasPermission(caps(CONTRACTOR_ROLE, extra), p))
    expect(held).toEqual(['inspections:assigned'])
  })

  it('nobody else holds inspections:assigned, not even administration', () => {
    for (const role of STAFF_ROLES.filter((r) => r !== CONTRACTOR_ROLE)) {
      for (const extra of [{}, { scope: 'ALL_DOMAINS' as const }, { isSystemAdmin: true }]) {
        expect(hasPermission(caps(role, extra), 'inspections:assigned')).toBe(false)
      }
    }
  })

  it('inspections:manage belongs to the people who run the buildings', () => {
    expect(hasPermission(caps('LIEGENSCHAFTEN'), 'inspections:manage')).toBe(true)
    // Legacy ADMIN rows carry isSystemAdmin, which holds every colleague verb.
    expect(hasPermission(caps('ADMIN', { isSystemAdmin: true }), 'inspections:manage')).toBe(true)
    expect(hasPermission(caps('BETREUUNG', { scope: 'ALL_DOMAINS' }), 'inspections:manage')).toBe(
      true,
    )
    expect(hasPermission(caps('JOBCOACH'), 'inspections:manage')).toBe(false)
    expect(hasPermission(caps('SOZIALARBEIT'), 'inspections:manage')).toBe(false)
    expect(hasPermission(caps(CONTRACTOR_ROLE), 'inspections:manage')).toBe(false)
  })

  it('leaves the expired-session stand-in unchanged', () => {
    expect(NARROWEST_CAPABILITIES.role).not.toBe(CONTRACTOR_ROLE)
    expect(hasPermission(NARROWEST_CAPABILITIES, 'inspections:assigned')).toBe(false)
  })

  it('sees one navigation entry: Meine Inspektionen', () => {
    const groups = visibleMegaMenuGroups(caps(CONTRACTOR_ROLE))
    expect(groups).toEqual([
      expect.objectContaining({ href: '/inspections/mine', label: 'Meine Inspektionen' }),
    ])
    // System links: only the ones every account has (own sign-in, help).
    expect(
      visibleSystemLinks(caps(CONTRACTOR_ROLE)).every((link) => link.permission === undefined),
    ).toBe(true)
  })

  it('an all-domains Betreuerin gets no "Meine Inspektionen" entry', () => {
    const groups = visibleMegaMenuGroups(caps('BETREUUNG', { scope: 'ALL_DOMAINS' }))
    expect(groups.some((g) => 'href' in g && g.href === '/inspections/mine')).toBe(false)
  })
})
