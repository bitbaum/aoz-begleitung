/**
 * Keeping unclaimed placeholder profiles out of the numbers the pilot is
 * judged on.
 *
 * ## Why this exists
 *
 * A PLACEHOLDER is a seeded profile with a plausible name and a real login
 * code, sitting in a real AOZ flat and waiting for the person who will claim
 * it at /register (`Resident.isPlaceholder`). Until that happens there is
 * nobody behind the row.
 *
 * Leaving placeholders in would not merely inflate a headcount, it would bend
 * the numbers the WRONG WAY: a seeded profile nobody is serving reads as a
 * client with no labour-market contact and no German level recorded, so the
 * more of them exist, the worse the service looks.
 *
 * SIMULATED rows (2026-12, `isSimulated` on Resident and HousingUnit) are left
 * out by exactly the same rule: the simulated world behind /demo is invented
 * people in invented flats, and nobody is serving them. A /demo persona's own
 * work queues are the mirror image — they show the simulated world and leave
 * the real one out (`loadPlaceholderScope(viewer)`); the pilot KPIs never pass
 * a viewer and so always count the real organisation only.
 *
 * History: until 2026-10-01 this module also excluded an invented demo world
 * (DEMO- flats, demo-prefixed residents, re-seeded nightly). Measured
 * 2026-09-03, seven of eight interpersonal incidents in 180 days were demo and
 * the page reported "67% mehr Konflikte" off them. That world was removed at
 * the owner's request; placeholders are the only seeded people left.
 *
 * ## Why a SET rather than a WHERE
 *
 * The ids are loaded into a set and applied as a pure predicate rather than
 * expressed as SQL, so `excludesPlaceholders` can be tested without a database
 * and proven by mutation. The flag is provenance, not "has no account": real
 * clients who never registered are real, and placeholder codes carry no prefix
 * because a code has to survive the takeover and cannot be re-prefixed.
 */

import { eq, ne, or } from 'drizzle-orm'
import { db, housingUnit, resident } from '@/lib/db'

/** The placeholder (and out-of-world) residents and units to leave out, by id. */
export interface PlaceholderScope {
  residentIds: ReadonlySet<string>
  /** Units of the other world (simulated ones, for everybody real). */
  housingUnitIds?: ReadonlySet<string>
}

export const EMPTY_PLACEHOLDER_SCOPE: PlaceholderScope = { residentIds: new Set() }

/** Anything that may carry a resident — placements, learning records, check-ins. */
export interface MaybePlaceholderRow {
  residentId?: string | null
  /** Rows about a flat (incidents, maintenance) carry the unit instead. */
  housingUnitId?: string | null
}

/** Keep this row in the pilot's numbers? */
export function isRealRow(row: MaybePlaceholderRow, scope: PlaceholderScope): boolean {
  if (row.residentId && scope.residentIds.has(row.residentId)) return false
  if (row.housingUnitId && scope.housingUnitIds?.has(row.housingUnitId)) return false
  return true
}

/** Filter a collection down to the rows about people actually being served. */
export function excludesPlaceholders<T extends MaybePlaceholderRow>(
  rows: readonly T[],
  scope: PlaceholderScope,
): T[] {
  return rows.filter((row) => isRealRow(row, scope))
}

/**
 * The same rule for WORK QUEUES, for rows that carry the person one level
 * down (a placement's `resident.id`, a care assignment's resident).
 *
 * A queue is a list of people somebody should go and see. A placeholder has
 * nobody behind it, so a task about one sends a Betreuerin to knock on a door
 * nobody has moved in behind — live 2026-10-02, «Check-ins diese Woche» named
 * three placeholders and «Kein Deutsch-Test erfasst» four. Every staff queue
 * builds from the rows this returns.
 */
export function servedRows<T>(
  rows: readonly T[],
  residentIdOf: (row: T) => string | null | undefined,
  scope: PlaceholderScope,
): T[] {
  return rows.filter((row) => isRealRow({ residentId: residentIdOf(row) }, scope))
}

/**
 * Which rows a viewer's queues (or, with no viewer, the pilot's KPIs) leave
 * out: placeholders always, and every row of the OTHER world — simulated rows
 * for everybody real, real rows for a /demo persona. Pure, so the rule is a
 * test; `loadPlaceholderScope` feeds it the flags.
 */
export function scopeFromFlags(
  residents: ReadonlyArray<{ id: string; isPlaceholder: boolean; isSimulated?: boolean | null }>,
  units: ReadonlyArray<{ id: string; isSimulated?: boolean | null }>,
  viewer?: { isSimulated?: boolean } | null,
): PlaceholderScope {
  const world = viewer?.isSimulated === true
  return {
    residentIds: new Set(
      residents
        .filter((r) => r.isPlaceholder || (r.isSimulated === true) !== world)
        .map((r) => r.id),
    ),
    housingUnitIds: new Set(
      units.filter((u) => (u.isSimulated === true) !== world).map((u) => u.id),
    ),
  }
}

/**
 * Load the scope once per analytics request. Without a viewer — every KPI —
 * it is the real organisation's numbers.
 *
 * Selects ids and flags only — nothing here reaches a UI.
 */
export async function loadPlaceholderScope(
  viewer?: { isSimulated?: boolean } | null,
): Promise<PlaceholderScope> {
  const world = viewer?.isSimulated === true
  const [residents, units] = await Promise.all([
    // Only who is left OUT is read: a handful, however many people there are.
    db.query.resident.findMany({
      where: or(eq(resident.isPlaceholder, true), ne(resident.isSimulated, world)),
      columns: { id: true, isPlaceholder: true, isSimulated: true },
    }),
    db.query.housingUnit.findMany({
      where: ne(housingUnit.isSimulated, world),
      columns: { id: true, isSimulated: true },
    }),
  ])
  return scopeFromFlags(residents, units, viewer)
}
