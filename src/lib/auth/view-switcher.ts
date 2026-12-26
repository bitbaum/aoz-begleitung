/**
 * Which views may the signed-in account switch to? One pure answer, asked by
 * both chromes (staff layout, portal layout) and tested without a browser.
 *
 * Three independent facts, never one:
 *  - `views`  the account holds BOTH a staff session and a client session
 *             (a staff user linked to a resident). One alone is not a choice.
 *  - `back`   this is somebody else's view (a colleague's, a demo persona's)
 *             and one's own account waits behind it: one tap returns there, and
 *             it is the ONLY way out offered. «Abmelden» next to it signed
 *             people out who meant «zurück».
 *  - `demo`   an administrator may look at the product as another role, always
 *             as an invented person. The view of a REAL colleague is opened on
 *             the team page, next to that person, and nowhere else.
 */
import type { StaffCapabilities } from './role-policy'

export type ViewKind = 'staff' | 'portal'

export interface ViewSwitcherAccess {
  views: { staff: boolean; portal: boolean; current: ViewKind } | null
  back: boolean
  demo: boolean
}

interface Subject extends StaffCapabilities {
  impersonatorId?: string | null
  isSimulated?: boolean
}

export function viewSwitcherAccess(args: {
  /** The signed-in staff member, if any. */
  user: Subject | null
  hasStaffAccess: boolean
  hasPortalAccess: boolean
  current: ViewKind
  /** `isVisiting()`: one's own account waits behind this session. */
  visiting: boolean
  /** `demoEnabled()` — whether /demo is configured. Never the code itself. */
  demoEnabled: boolean
}): ViewSwitcherAccess {
  const { user } = args
  const back = args.visiting || Boolean(user?.impersonatorId)
  const both = args.hasStaffAccess && args.hasPortalAccess && !back
  return {
    views: both ? { staff: true, portal: true, current: args.current } : null,
    back,
    demo: Boolean(user?.isSystemAdmin) && !user?.isSimulated && !back && args.demoEnabled,
  }
}
