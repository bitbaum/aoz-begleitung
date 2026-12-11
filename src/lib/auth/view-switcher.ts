/**
 * Which views may the signed-in account switch to? One pure answer, asked by
 * both chromes (staff layout, portal layout) and tested without a browser.
 *
 * Three independent facts, never one:
 *  - `views`      the account holds BOTH a staff session and a client session
 *                 (a staff user linked to a resident). One alone is not a choice.
 *  - `colleagues` may open a read-only colleague view. Rides on the SAME rule as
 *                 POST /api/auth/impersonate (`users:manage`), so a Jobcoach never
 *                 sees the list and a /demo persona (which is denied that
 *                 permission) never lists the real team.
 *  - `back`       the session is borrowed: one tap returns to the opener.
 */
import { hasPermission } from './role-policy'
import type { StaffCapabilities, StaffRole } from './role-policy'

export type ViewKind = 'staff' | 'portal'

export interface ViewSwitcherAccess {
  views: { staff: boolean; portal: boolean; current: ViewKind } | null
  colleagues: boolean
  back: boolean
  demo: boolean
}

interface Subject extends StaffCapabilities {
  impersonatorId?: string | null
}

export function viewSwitcherAccess(args: {
  /** The signed-in staff member, if any. */
  user: Subject | null
  hasStaffAccess: boolean
  hasPortalAccess: boolean
  current: ViewKind
  /** `demoEnabled()` — whether /demo is configured. Never the code itself. */
  demoEnabled: boolean
}): ViewSwitcherAccess {
  const { user } = args
  const borrowed = Boolean(user?.impersonatorId)
  const both = args.hasStaffAccess && args.hasPortalAccess && !borrowed
  return {
    views: both ? { staff: true, portal: true, current: args.current } : null,
    colleagues: user !== null && !borrowed && hasPermission(user, 'users:manage'),
    back: borrowed,
    demo: user !== null && !borrowed && args.demoEnabled && Boolean(user.isSystemAdmin),
  }
}

/** The role groups of the colleague list, in the order a person looks for them. */
export const COLLEAGUE_ROLE_ORDER: readonly StaffRole[] = [
  'BETREUUNG',
  'SOZIALARBEIT',
  'JOBCOACH',
  'FREIWILLIGENARBEIT',
  'LIEGENSCHAFTEN',
  'INSPEKTION',
  'ADMIN',
]

export interface Colleague {
  id: string
  name: string
  role: string
}

/**
 * Who appears in the colleague list: ACTIVE people of the caller's own world
 * (real for a real caller, simulated only for a simulated one), never the
 * caller, never a volunteer (TANDEM has no staff chrome to borrow — the admin
 * layout redirects them, which would strand the opener without a banner).
 */
export function selectViewableColleagues(
  rows: ReadonlyArray<Colleague & { active: boolean; isSimulated: boolean }>,
  caller: { id: string; isSimulated?: boolean },
): Colleague[] {
  const world = Boolean(caller.isSimulated)
  return rows
    .filter(
      (row) =>
        row.active && row.id !== caller.id && row.role !== 'TANDEM' && row.isSimulated === world,
    )
    .map(({ id, name, role }) => ({ id, name, role }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
}
