/**
 * The staff desks (config/roles.ts) are the ONE place a role's working day is
 * declared. These tests run over every StaffRole, so a new role or an edited
 * desk is checked by construction rather than by someone remembering to add a
 * case.
 */

import { describe, expect, it } from 'vitest'

import {
  STAFF_ROLES,
  hasPermission,
  type StaffCapabilities,
  type StaffRole,
} from '@/lib/auth/role-policy'
import { DASHBOARD_SECTIONS, dashboardSections, fallbackCta } from '@/lib/config/dashboard'
import { defaultDossierTab } from '@/lib/config/dossier'
import { defaultIntegrationBoardForRole } from '@/lib/config/integration-boards'
import { STAFF_DESKS, caseloadQueueFor, deskFor } from '@/lib/config/roles'

const own = (role: StaffRole): StaffCapabilities => ({
  role,
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
})

describe.each(STAFF_ROLES.map((role) => [role]))('the %s desk', (role) => {
  const desk = deskFor(role)

  it('is the dashboard: sections render in exactly the desk order', () => {
    expect(dashboardSections(own(role))).toEqual(desk.sections)
  })

  it('never lists a section the role may not see (nothing is dropped silently)', () => {
    for (const section of desk.sections) {
      expect({ section, held: hasPermission(own(role), DASHBOARD_SECTIONS[section]) }).toEqual({
        section,
        held: true,
      })
    }
  })

  it('decides the dossier tab and the integration board', () => {
    expect(defaultDossierTab(role)).toBe(desk.dossierTab)
    expect(defaultIntegrationBoardForRole(role)).toBe(desk.integrationBoard)
  })

  it('offers a quiet-day button the role may actually press', () => {
    expect(hasPermission(own(role), desk.quietDay.permission)).toBe(true)
    expect(fallbackCta(own(role)).href).toBe(desk.quietDay.href)
  })

  it('names the work in one line of Swiss German', () => {
    expect(desk.description.length).toBeGreaterThan(10)
    expect(desk.description).not.toContain('\n')
    expect(desk.description).not.toContain('ß')
  })
})

describe('what each desk is FOR', () => {
  it('keeps check-ins off the Liegenschaften desk entirely', () => {
    const desk = STAFF_DESKS.LIEGENSCHAFTEN
    expect(desk.sections).not.toContain('checkIns')
    expect(desk.checkInChip).toBe(false)
    // Its quiet day is the housing stock, never somebody else's statistics.
    expect(desk.quietDay.href).not.toBe('/analytics')
  })

  it('builds a caseload queue only for the two integration desks', () => {
    expect(STAFF_ROLES.filter((role) => caseloadQueueFor(role) !== null)).toEqual([
      'JOBCOACH',
      'FREIWILLIGENARBEIT',
    ])
  })
})

describe('reach over every domain', () => {
  it('puts the own desk first, then every other section the viewer may see', () => {
    const allDomains: StaffCapabilities = {
      role: 'BETREUUNG',
      scope: 'ALL_DOMAINS',
      isSystemAdmin: false,
    }
    const sections = dashboardSections(allDomains)
    expect(sections.slice(0, STAFF_DESKS.BETREUUNG.sections.length)).toEqual(
      STAFF_DESKS.BETREUUNG.sections,
    )
    expect(sections).toContain('maintenance')
    expect(sections).toContain('transferRequests')
    expect(sections).not.toContain('team')
  })

  it('gives system administration every section, whatever its stored scope', () => {
    const admin: StaffCapabilities = { role: 'JOBCOACH', scope: 'OWN_DOMAIN', isSystemAdmin: true }
    expect([...dashboardSections(admin)].sort()).toEqual(Object.keys(DASHBOARD_SECTIONS).sort())
  })
})
