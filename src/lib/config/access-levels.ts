/**
 * The classes of staff account, as one question instead of two technical ones.
 *
 * Which AREA somebody works in is their role; how much they may do is one of
 * these three. The two stored facts (`scope`, `isSystemAdmin`) follow from the
 * answer, so a form can never save a combination nobody chose.
 * @see lib/auth/role-policy.ts
 */
import type { StaffScopeId } from '@/lib/auth/role-policy'
import { workOf } from './desks'

export const ACCESS_LEVEL_IDS = ['AREA', 'ALL_AREAS', 'ADMINISTRATION'] as const
export type AccessLevelId = (typeof ACCESS_LEVEL_IDS)[number]

export const ACCESS_LEVELS: Record<
  AccessLevelId,
  { label: string; hint: string; scope: StaffScopeId; isSystemAdmin: boolean }
> = {
  AREA: {
    label: 'Eigener Bereich',
    hint: 'Arbeitet nur in der eigenen Rolle.',
    scope: 'OWN_DOMAIN',
    isSystemAdmin: false,
  },
  ALL_AREAS: {
    label: 'Alle Bereiche',
    hint: `Kann die Arbeit jeder Rolle machen: Wohnen, ${workOf('SOZIALARBEIT')}, ${workOf('JOBCOACH')}, ${workOf('FREIWILLIGENARBEIT')}.`,
    scope: 'ALL_DOMAINS',
    isSystemAdmin: false,
  },
  ADMINISTRATION: {
    label: 'Administration',
    hint: 'Kann alles: jede Rolle, dazu Team, Einstellungen und Beschwerden.',
    scope: 'ALL_DOMAINS',
    isSystemAdmin: true,
  },
}

export function accessLevelOf(person: { scope: string; isSystemAdmin: boolean }): AccessLevelId {
  if (person.isSystemAdmin) return 'ADMINISTRATION'
  return person.scope === 'ALL_DOMAINS' ? 'ALL_AREAS' : 'AREA'
}
