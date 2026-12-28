/**
 * What waits on the TEAM and used to sit on one page nobody had a reason to
 * open: a requested appointment, a found job, a new report, a pair without a
 * meeting. One list of kinds; the home, the badge and the "next step" read it.
 *
 * `roles` is whose working day it is; a viewer with reach over every domain
 * sees each kind their permissions allow. Client-safe: words and rules only,
 * the queries live in `lib/inbox/team-tasks.ts`.
 */
import {
  hasAllDomainReach,
  hasPermission,
  type StaffCapabilities,
  type StaffPermission,
  type StaffRole,
} from '@/lib/auth/role-policy'
import { hasModule } from './brand'
import { worksAs } from './desks'

export const TEAM_TASK_KINDS = [
  'reports',
  'appointments',
  'goals',
  'clientMoves',
  'quiet',
  'cvLooks',
  'drafts',
  'leads',
  'tandems',
  'complaints',
  'moves',
  'inspections',
  'withoutTeam',
  'suggestions',
  'reportedPosts',
] as const
export type TeamTaskKind = (typeof TEAM_TASK_KINDS)[number]

interface TeamTaskDef {
  permission: StaffPermission
  roles: readonly StaffRole[]
  title: string
  action: string
  /** Where all of them are. */
  href: string
}

export const TEAM_TASKS: Record<TeamTaskKind, TeamTaskDef> = {
  reports: {
    permission: 'incidents:write',
    roles: ['BETREUUNG', 'SOZIALARBEIT'],
    title: 'Neue Meldungen',
    action: 'Lesen und den nächsten Schritt festlegen',
    href: '/incidents?status=open',
  },
  appointments: {
    permission: 'residents:read',
    roles: ['BETREUUNG', 'SOZIALARBEIT', 'JOBCOACH', 'FREIWILLIGENARBEIT'],
    title: 'Terminwünsche',
    action: 'Bestätigen oder absagen',
    href: '/residents',
  },
  goals: {
    permission: 'residents:read',
    roles: ['BETREUUNG', 'SOZIALARBEIT', 'JOBCOACH', 'FREIWILLIGENARBEIT'],
    title: 'Ziele ohne Hilfe',
    action: 'Jemand möchte etwas erreichen: übernehmen und den ersten Schritt machen',
    href: '/residents',
  },
  clientMoves: {
    permission: 'opportunities:write',
    roles: ['JOBCOACH', 'FREIWILLIGENARBEIT'],
    title: 'Antworten zu Stellen und Einsätzen',
    action: 'Jetzt den nächsten Schritt machen',
    href: '/opportunities',
  },
  quiet: {
    permission: 'opportunities:write',
    roles: ['JOBCOACH', 'FREIWILLIGENARBEIT'],
    title: 'Nachfragen',
    action: 'Übernommen, und seither ist es still',
    href: '/opportunities/applications',
  },
  cvLooks: {
    permission: 'career:read',
    roles: ['JOBCOACH'],
    title: 'Lebensläufe zum Anschauen',
    action: 'Die Rückmeldung ist vorbereitet',
    href: '/residents',
  },
  drafts: {
    permission: 'opportunities:write',
    roles: ['JOBCOACH', 'FREIWILLIGENARBEIT'],
    title: 'Plätze zur Prüfung',
    action: 'Eingereicht, noch nicht veröffentlicht',
    href: '/opportunities?status=DRAFT',
  },
  leads: {
    permission: 'opportunities:write',
    roles: ['JOBCOACH'],
    title: 'Neue Stellen zum Aufnehmen',
    action: 'Sie passen zu dem, was Ihre Leute suchen',
    href: '/opportunities/suggestions',
  },
  tandems: {
    permission: 'tandem:coordinate',
    roles: ['FREIWILLIGENARBEIT'],
    title: 'Tandems',
    action: 'Hier geht es ohne Sie nicht weiter',
    href: '/tandems',
  },
  complaints: {
    permission: 'complaints:read',
    roles: [],
    title: 'Beschwerden',
    action: 'Lesen und beantworten',
    href: '/complaints',
  },
  moves: {
    permission: 'placements:write',
    roles: ['LIEGENSCHAFTEN'],
    title: 'Bewilligte Umzüge',
    action: 'Neue Wohnung zuteilen',
    href: '/transfer-requests?status=APPROVED',
  },
  inspections: {
    permission: 'inspections:manage',
    roles: ['LIEGENSCHAFTEN'],
    title: 'Abnahmen ohne Termin',
    action: 'Termin festlegen',
    href: '/inspections',
  },
  withoutTeam: {
    permission: 'residents:write',
    roles: ['BETREUUNG'],
    title: 'Ohne Ansprechperson',
    action: 'Eine zuständige Person bestimmen',
    href: '/residents',
  },
  suggestions: {
    permission: 'activities:write',
    roles: ['FREIWILLIGENARBEIT'],
    title: 'Vorgeschlagene Aktivitäten',
    action: 'Prüfen und veröffentlichen',
    href: '/activities',
  },
  reportedPosts: {
    permission: 'marketplace:moderate',
    roles: ['FREIWILLIGENARBEIT'],
    title: 'Gemeldete Inserate',
    action: 'Ansehen und entscheiden',
    href: '/marketplace',
  },
}

export interface TeamTask {
  kind: TeamTaskKind
  id: string
  /** Who or what it is about. */
  label: string
  detail?: string
  href: string
  since: Date
}

/** The kinds that are this viewer's work, in the order they are shown. */
export function teamTaskKindsFor(viewer: StaffCapabilities): TeamTaskKind[] {
  return TEAM_TASK_KINDS.filter((kind) => {
    const { permission, roles } = TEAM_TASKS[kind]
    if (!hasPermission(viewer, permission)) return false
    if (kind === 'complaints') return hasModule('complaints')
    return hasAllDomainReach(viewer) || worksAs(viewer.role).some((work) => roles.includes(work))
  })
}
