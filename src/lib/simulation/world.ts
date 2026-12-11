/**
 * Two worlds in one database: the real organisation, and the simulated one
 * `/demo` personas live in (`isSimulated` on Resident, HousingUnit, User).
 *
 * A viewer sees the world they belong to: a real colleague never meets an
 * invented client in their lists, and a demo persona — opened by one shared
 * access code — never opens a real person's file. Pure, so the rule is a unit
 * test; the SQL fragments need no database.
 *
 * ## Where it applies — everywhere person-linked data is listed or opened
 *
 * Every staff page and API route that reads resident-, unit-, placement- or
 * person-linked rows applies one of the fragments below (lists) or one of the
 * `…InWorld` checks (a detail page answers 404, a write throws). Pinned by
 * `__tests__/world-guard.test.ts`, which scans `src/app/(admin)` and
 * `src/app/api` and fails on a file that reads such a table without either.
 * Queues and KPIs additionally go through `lib/analytics/real-data.ts`.
 * Personas are also seeded with ASSIGNED_UNITS on simulated units only, so
 * every site-filtered surface (`lib/auth/site-access.ts`) keeps them inside
 * their world as a second line.
 *
 * Rows of the newer tables carry no flag of their own: they belong to the
 * world of the resident, unit or volunteer they hang off. The shared address
 * directory is REAL reference data in both
 * worlds — a persona may read it but never write it (see
 * `assertRealWorldWriter`).
 */
import { eq, inArray, sql, type SQL } from 'drizzle-orm'
import { QueryBuilder, type PgColumn } from 'drizzle-orm/pg-core'
import {
  db,
  housingUnit,
  opportunity,
  placementSpot,
  resident,
  tandemVolunteer,
  user,
} from '@/lib/db'

// A standalone builder: these helpers only CONSTRUCT fragments and must not
// touch the lazy db client (tests and `next build` run without DATABASE_URL).
const qb = new QueryBuilder()

export interface WorldViewer {
  isSimulated?: boolean
}

/** Which world a viewer is in: true for a demo persona, false for everybody real. */
export function viewerWorld(viewer: WorldViewer | null | undefined): boolean {
  return viewer?.isSimulated === true
}

/** Whether a row belongs to the viewer's world. */
export function inViewerWorld(
  viewer: WorldViewer | null | undefined,
  row: { isSimulated?: boolean | null },
): boolean {
  return (row.isSimulated === true) === viewerWorld(viewer)
}

/** `where` fragment on Resident: only the viewer's world. */
export function residentWorldFilter(viewer: WorldViewer | null | undefined): SQL {
  return eq(resident.isSimulated, viewerWorld(viewer))
}

/** `where` fragment on HousingUnit: only the viewer's world. */
export function unitWorldFilter(viewer: WorldViewer | null | undefined): SQL {
  return eq(housingUnit.isSimulated, viewerWorld(viewer))
}

/** `where` fragment on TandemVolunteer: only the viewer's world. */
export function volunteerWorldFilter(viewer: WorldViewer | null | undefined): SQL {
  return eq(tandemVolunteer.isSimulated, viewerWorld(viewer))
}

/** `where` fragment on User (staff accounts): only the viewer's world. */
export function userWorldFilter(viewer: WorldViewer | null | undefined): SQL {
  return eq(user.isSimulated, viewerWorld(viewer))
}

/**
 * `where` fragment for a row that POINTS AT a resident (`residentId` on a
 * placement, a learning record, a message…): only residents of the viewer's
 * world. The caller names its table's column.
 */
export function residentIdInWorld(
  viewer: WorldViewer | null | undefined,
  residentIdColumn: PgColumn,
): SQL {
  return inArray(
    residentIdColumn,
    qb
      .select({ id: resident.id })
      .from(resident)
      .where(eq(resident.isSimulated, viewerWorld(viewer))),
  )
}

/** The same for a row that points at a unit (`housingUnitId`). */
export function unitIdInWorld(
  viewer: WorldViewer | null | undefined,
  housingUnitIdColumn: PgColumn,
): SQL {
  return inArray(
    housingUnitIdColumn,
    qb
      .select({ id: housingUnit.id })
      .from(housingUnit)
      .where(eq(housingUnit.isSimulated, viewerWorld(viewer))),
  )
}

/** Listings and applicants must belong to the same world. */
export function opportunityWorldFilter(viewer: WorldViewer | null | undefined): SQL {
  return eq(opportunity.isSimulated, viewerWorld(viewer))
}

export function opportunityIdInWorld(
  viewer: WorldViewer | null | undefined,
  opportunityIdColumn: PgColumn,
): SQL {
  return inArray(
    opportunityIdColumn,
    qb.select({ id: opportunity.id }).from(opportunity).where(opportunityWorldFilter(viewer)),
  )
}

/** Unknown or opposite-world listing ids do not confer access. */
export async function opportunityInWorld(
  viewer: WorldViewer | null | undefined,
  opportunityId: string,
): Promise<boolean> {
  const row = await db.query.opportunity.findFirst({
    where: eq(opportunity.id, opportunityId),
    columns: { isSimulated: true },
  })
  return row !== undefined && inViewerWorld(viewer, row)
}

/**
 * For a row whose resident link is OPTIONAL (an incident may name nobody):
 * no resident, or a resident of the viewer's world. Pair it with the unit
 * fragment when the row also points at a flat.
 */
export function optionalResidentIdInWorld(
  viewer: WorldViewer | null | undefined,
  residentIdColumn: PgColumn,
): SQL {
  return sql`(${residentIdColumn} is null or ${residentIdInWorld(viewer, residentIdColumn)})`
}

/** The same for an optional unit link. */
export function optionalUnitIdInWorld(
  viewer: WorldViewer | null | undefined,
  housingUnitIdColumn: PgColumn,
): SQL {
  return sql`(${housingUnitIdColumn} is null or ${unitIdInWorld(viewer, housingUnitIdColumn)})`
}

/** For a row a staff user authored or is assigned to (`userId` columns). */
export function userIdInWorld(viewer: WorldViewer | null | undefined, userIdColumn: PgColumn): SQL {
  return inArray(
    userIdColumn,
    qb
      .select({ id: user.id })
      .from(user)
      .where(eq(user.isSimulated, viewerWorld(viewer))),
  )
}

/** Thrown by a write that would cross worlds. Reads answer 404 instead. */
export class WorldMismatchError extends Error {
  constructor() {
    super('Nicht gefunden.')
    this.name = 'WorldMismatchError'
  }
}

/** Does this resident belong to the viewer's world? An unknown id is `false`. */
export async function residentInWorld(
  viewer: WorldViewer | null | undefined,
  residentId: string,
): Promise<boolean> {
  const row = await db.query.resident.findFirst({
    where: eq(resident.id, residentId),
    columns: { isSimulated: true },
  })
  return row !== undefined && inViewerWorld(viewer, row)
}

/** Does this unit belong to the viewer's world? An unknown id is `false`. */
export async function unitInWorld(
  viewer: WorldViewer | null | undefined,
  housingUnitId: string,
): Promise<boolean> {
  const row = await db.query.housingUnit.findFirst({
    where: eq(housingUnit.id, housingUnitId),
    columns: { isSimulated: true },
  })
  return row !== undefined && inViewerWorld(viewer, row)
}

/**
 * For writes: throw unless every named resident and unit is in the viewer's
 * world. Null/undefined ids are skipped (an optional link).
 */
export async function assertInWorld(
  viewer: WorldViewer | null | undefined,
  refs: {
    residentIds?: readonly (string | null | undefined)[]
    housingUnitIds?: readonly (string | null | undefined)[]
    opportunityIds?: readonly (string | null | undefined)[]
  },
): Promise<void> {
  for (const id of refs.residentIds ?? []) {
    if (id && !(await residentInWorld(viewer, id))) throw new WorldMismatchError()
  }
  for (const id of refs.opportunityIds ?? []) {
    if (id && !(await opportunityInWorld(viewer, id))) throw new WorldMismatchError()
  }
  for (const id of refs.housingUnitIds ?? []) {
    if (id && !(await unitInWorld(viewer, id))) throw new WorldMismatchError()
  }
}

/**
 * For writes that name a spot (room/bed) next to a unit already asserted with
 * `assertInWorld`: throw unless every named spot belongs to THAT unit. A spot
 * has no world of its own, so membership is what keeps it in the world —
 * without it a ticket for a real flat could point at a /demo room, or a spot
 * could hang under another flat's parent. Null/empty ids are skipped.
 */
export async function assertSpotsOfUnit(
  housingUnitId: string,
  spotIds: readonly (string | null | undefined)[],
): Promise<void> {
  for (const id of spotIds) {
    if (!id) continue
    const row = await db.query.placementSpot.findFirst({
      where: eq(placementSpot.id, id),
      columns: { housingUnitId: true },
    })
    if (!row || row.housingUnitId !== housingUnitId) throw new WorldMismatchError()
  }
}

/**
 * Shared REAL reference data (the address directory, partner
 * links, activities) is read in both worlds and written only by real staff:
 * /demo is opened by one shared access code, so a persona must not be able to
 * change what real clients and colleagues rely on.
 */
export function assertRealWorldWriter(viewer: WorldViewer | null | undefined): void {
  if (viewerWorld(viewer)) throw new WorldMismatchError()
}
