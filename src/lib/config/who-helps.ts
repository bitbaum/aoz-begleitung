import type { CareRoleId } from '@/lib/config/care'
import type { PortalNavGroup } from '@/lib/config/navigation'

/**
 * «Wer hilft»: for each life area of the portal, the people on my team who
 * help with it. One mapping, read by every page that shows the card, so
 * "who do I ask about my flat?" has the same answer everywhere.
 *
 *   care          a seat on the client's care team (CareAssignment.role)
 *   unitProperty  the Liegenschaften staff assigned to my flat (StaffUnit)
 *
 * Order matters: the first source is who to ask first.
 */
export type HelperSource = { kind: 'care'; role: CareRoleId } | { kind: 'unitProperty' }

export type WhoHelpsArea = Exclude<PortalNavGroup, 'account'>

export const WHO_HELPS: Record<WhoHelpsArea, readonly HelperSource[]> = {
  living: [{ kind: 'care', role: 'HOUSING' }, { kind: 'unitProperty' }],
  health: [
    { kind: 'care', role: 'HOUSING' },
    { kind: 'care', role: 'SOCIAL' },
  ],
  integration: [
    { kind: 'care', role: 'JOB' },
    { kind: 'care', role: 'VOLUNTEERING' },
  ],
  community: [{ kind: 'care', role: 'VOLUNTEERING' }],
  concerns: [{ kind: 'care', role: 'HOUSING' }],
  team: [
    { kind: 'care', role: 'HOUSING' },
    { kind: 'care', role: 'SOCIAL' },
    { kind: 'care', role: 'JOB' },
    { kind: 'care', role: 'VOLUNTEERING' },
  ],
}

/** What a helper is to me, as a message key suffix: care role or the property desk. */
export type HelperRole = CareRoleId | 'PROPERTY'

export interface Helper {
  staffId: string
  name: string
  /** Every hat this person wears for this area, in config order. */
  roles: HelperRole[]
}

export interface HelperInputs {
  /** My care team, one seat per role; an empty seat has no staffId. */
  seats: readonly { role: CareRoleId; staffId: string | null; staffName: string | null }[]
  /** Liegenschaften staff assigned to my flat. */
  unitProperty: readonly { staffId: string; name: string }[]
}

/**
 * The helpers for one area, in the order the config names them. A person who
 * holds two of the area's seats appears once, with both roles — the reader
 * wants to know whom to write to, not how the seats are filed.
 */
export function helpersFor(area: WhoHelpsArea, inputs: HelperInputs): Helper[] {
  const byId = new Map<string, Helper>()
  const add = (staffId: string, name: string, role: HelperRole) => {
    const existing = byId.get(staffId)
    if (existing) {
      if (!existing.roles.includes(role)) existing.roles.push(role)
      return
    }
    byId.set(staffId, { staffId, name, roles: [role] })
  }
  for (const source of WHO_HELPS[area]) {
    if (source.kind === 'care') {
      const seat = inputs.seats.find((item) => item.role === source.role)
      if (seat?.staffId && seat.staffName) add(seat.staffId, seat.staffName, source.role)
    } else {
      for (const person of inputs.unitProperty) add(person.staffId, person.name, 'PROPERTY')
    }
  }
  return [...byId.values()]
}

/** Everyone who helps with anything — the people a message may be addressed to. */
export function allHelpers(inputs: HelperInputs): Helper[] {
  const seen = new Map<string, Helper>()
  for (const area of Object.keys(WHO_HELPS) as WhoHelpsArea[]) {
    for (const helper of helpersFor(area, inputs)) {
      if (!seen.has(helper.staffId)) seen.set(helper.staffId, helper)
    }
  }
  return [...seen.values()]
}
