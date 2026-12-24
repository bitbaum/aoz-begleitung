/**
 * Presenting: jump between the two sides of the same story.
 *
 * Whoever shows this product says "and this is what the client sees" twenty
 * times an hour. This module answers the two questions behind that sentence:
 * WHO am I on the other side, and WHERE — the message the coach is reading is
 * the message in the client's portal, so the switch lands on the counterpart
 * page rather than on a home screen.
 *
 * It belongs to /demo alone. Nothing here can open a door: the sign-in route
 * still demands the demo unlock and still only ever becomes a simulated person.
 */
import { visibleMegaMenuGroups } from '@/lib/config/navigation'
import type { StaffRole } from '@/lib/auth/role-policy'
import { DEMO_PERSONAS, personaByKey, type DemoPersona, type PersonaSide } from './personas'

/** Remembers which staff role was being shown, so switching back returns to it. */
export const PRESENTER_COOKIE = 'demo_presenter_role'

const DEFAULT_STAFF = 'betreuung'
const CLIENT = 'klient'

/** The same subject on both sides. First match wins, longest path first. */
const COUNTERPARTS: ReadonlyArray<readonly [staff: string, client: string]> = [
  ['/transfer-requests', '/portal/transfer'],
  ['/opportunities', '/portal/opportunities'],
  ['/activities', '/portal/agenda'],
  ['/marketplace', '/portal/marketplace'],
  ['/maintenance', '/portal/reports'],
  ['/complaints', '/portal/complaints'],
  ['/directory', '/portal/directory'],
  ['/approvals', '/portal/unterlagen'],
  ['/incidents', '/portal/reports'],
  ['/messages', '/portal/messages'],
  ['/learning', '/portal/learning'],
  ['/housing', '/portal/apartment'],
  ['/tandems', '/portal/tandem'],
  ['/freiwillig', '/portal/tandem'],
  ['/chores', '/portal/chores'],
  ['/events', '/portal/agenda'],
  ['/rules', '/portal/rules'],
]

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`)

function mayOpen(persona: DemoPersona, href: string): boolean {
  const groups = visibleMegaMenuGroups({
    role: persona.role as StaffRole,
    scope: persona.scope ?? 'OWN_DOMAIN',
    isSystemAdmin: Boolean(persona.isSystemAdmin),
  })
  return groups.some((group) =>
    'items' in group ? group.items.some((item) => item.href === href) : group.href === href,
  )
}

/** Where `persona` should arrive, coming from `from`. Always a path we wrote. */
export function presenterLanding(persona: DemoPersona, from: string): string {
  if (persona.side === 'resident') {
    return COUNTERPARTS.find(([staff]) => under(from, staff))?.[1] ?? '/portal'
  }
  const staff =
    COUNTERPARTS.find(([, client]) => under(from, client))?.[0] ??
    // Between two staff roles: stay on the same page if the next one has it.
    COUNTERPARTS.find(([path]) => under(from, path))?.[0]
  return staff && mayOpen(persona, staff) ? staff : '/'
}

/** The persona to become when the presenter switches SIDE, not role. */
export function personaForSide(side: PersonaSide, remembered?: string): DemoPersona | undefined {
  if (side === 'resident') return personaByKey(CLIENT)
  const last = remembered ? personaByKey(remembered) : undefined
  return last?.side === 'staff' ? last : personaByKey(DEFAULT_STAFF)
}

/** Staff roles offered in the presenter bar: key and name of the role. */
export const PRESENTER_ROLES = DEMO_PERSONAS.filter((persona) => persona.side === 'staff').map(
  ({ key, label }) => ({ key, label }),
)

/** Which persona a simulated staff session is. */
export function presenterRoleOf(user: {
  role: string
  isSystemAdmin?: boolean
}): string | undefined {
  return DEMO_PERSONAS.find(
    (persona) =>
      persona.side === 'staff' &&
      Boolean(persona.isSystemAdmin) === Boolean(user.isSystemAdmin) &&
      persona.role === user.role,
  )?.key
}
