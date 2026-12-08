/**
 * The move-in checklist (strategy B11). SSOT for its items.
 *
 * Every part of a good move-in already existed — house rules with
 * acknowledgement, a chore rota, events — but nothing STARTED the sequence when
 * a placement was made. The checklist is that trigger: every placement that
 * started within MOVE_IN_WINDOW_DAYS has one, derived from the placement
 * itself, so it cannot be forgotten by a code path that creates placements.
 * A ticked item is one `MoveInChecklistItem` row (who, when).
 *
 * `residentSees` marks the newcomer's own part: the portal shows those items
 * (in the reader's language, `housing.moveIn.item.<id>`) with where to go.
 */

export const MOVE_IN_ITEM_IDS = [
  'houseRules',
  'choreRota',
  'keys',
  'welcome',
  'moveInInspection',
] as const
export type MoveInItemId = (typeof MOVE_IN_ITEM_IDS)[number]

export interface MoveInItem {
  id: MoveInItemId
  /** Staff German. */
  label: string
  residentSees: boolean
  /** Where the newcomer does their part, if there is a page for it. */
  portalHref?: string
}

export const MOVE_IN_ITEMS: readonly MoveInItem[] = [
  {
    id: 'houseRules',
    label: 'Hausregeln gelesen und bestätigt',
    residentSees: true,
    portalHref: '/portal/rules',
  },
  {
    id: 'choreRota',
    label: 'Im Ämtliplan eingetragen',
    residentSees: true,
    portalHref: '/portal/chores',
  },
  { id: 'keys', label: 'Schlüssel übergeben', residentSees: true },
  { id: 'welcome', label: 'Begrüssung und Einführung gemacht', residentSees: true },
  { id: 'moveInInspection', label: 'Übergabe-Inspektion gemacht', residentSees: false },
]

/** A placement keeps its checklist on the list this long after it started. */
export const MOVE_IN_WINDOW_DAYS = 30

export function isMoveInItemId(value: string): value is MoveInItemId {
  return (MOVE_IN_ITEM_IDS as readonly string[]).includes(value)
}
