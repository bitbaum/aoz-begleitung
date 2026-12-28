/**
 * Who and what a room search looks at.
 *
 * EVERY free home is compared, also when there are thousands: leaving some out
 * silently would be a decision nobody made. But they are read a stretch at a
 * time and only the best are kept, so one search neither fills the memory nor
 * keeps everybody else waiting.
 */
import { and, asc, desc, eq, exists, inArray, notExists, or, sql, type SQL } from 'drizzle-orm'
import { db, housingUnit, placement, placementSpot, resident, type Resident } from '@/lib/db'
import { residentWorldFilter, unitWorldFilter, type WorldViewer } from '@/lib/simulation/world'
import type { MatchUnit } from './types'

/** Rows compared at once: large enough to be quick, small enough to let others in between. */
const STRETCH = 200

type Viewer = WorldViewer | null | undefined

/** The best `limit` over all stretches; equals stay in the order they came. */
export async function bestOf<Row, Result>(
  stretches: AsyncIterable<Row[]>,
  judge: (rows: Row[]) => Result[] | Promise<Result[]>,
  compare: (a: Result, b: Result) => number,
  limit: number,
): Promise<Result[]> {
  let best: Result[] = []
  for await (const rows of stretches) {
    best = [...best, ...(await judge(rows))].sort(compare).slice(0, limit)
  }
  return best
}

const livesSomewhere = db
  .select({ one: sql`1` })
  .from(placement)
  .where(and(eq(placement.residentId, resident.id), eq(placement.status, 'ACTIVE')))

/** People in care without a room. */
export const withoutRoom = (viewer: Viewer): SQL | undefined =>
  and(eq(resident.status, 'ACTIVE'), residentWorldFilter(viewer), notExists(livesSomewhere))

/** People who have a room. */
export const withRoom = (viewer: Viewer): SQL | undefined =>
  and(eq(resident.status, 'PLACED'), residentWorldFilter(viewer), exists(livesSomewhere))

const bedsTaken = sql<number>`(select count(*) from ${placement} where ${placement.housingUnitId} = ${housingUnit.id} and ${placement.status} = 'ACTIVE')`

/** Homes people can live in, with fewer people than beds. */
export const withFreeBed = (viewer: Viewer): SQL | undefined =>
  and(openHomes(viewer), sql`${bedsTaken} < ${housingUnit.totalBeds}`)

/** Homes with a bed or room that can be given to somebody now. */
export const withFreeSpot = (viewer: Viewer, types: readonly string[]): SQL | undefined =>
  and(
    openHomes(viewer),
    inArray(
      housingUnit.id,
      db
        .select({ id: placementSpot.housingUnitId })
        .from(placementSpot)
        .where(
          and(
            eq(placementSpot.status, 'AVAILABLE'),
            inArray(placementSpot.type, types as (typeof placementSpot.type.enumValues)[number][]),
          ),
        ),
    ),
  )

export const openHomes = (viewer: Viewer): SQL | undefined =>
  and(inArray(housingUnit.status, ['AVAILABLE', 'FULL']), unitWorldFilter(viewer))

/** One home as a search compares it: who lives there, and in which room. */
export async function loadHomes(where: SQL | undefined): Promise<MatchUnit[]> {
  const units = await db.query.housingUnit.findMany({
    where,
    with: {
      placements: { where: eq(placement.status, 'ACTIVE'), with: { resident: true } },
      spots: { orderBy: [asc(placementSpot.code)] },
    },
    orderBy: [asc(housingUnit.code)],
  })
  // Who sleeps in which bed is the same list again: put together here, not read twice.
  return units.map((unit) => ({
    ...unit,
    spots: unit.spots.map((spot) => ({
      ...spot,
      placements: unit.placements.filter((one) => one.spotId === spot.id),
    })),
  }))
}

/** The homes with a free bed, by code: a page of them, and how many there are. */
export async function listFreeHomes(viewer: Viewer, limit: number) {
  const where = withFreeBed(viewer)
  const [homes, total] = await Promise.all([
    db
      .select({
        id: housingUnit.id,
        code: housingUnit.code,
        nickname: housingUnit.nickname,
        address: housingUnit.address,
        wheelchairAccess: housingUnit.wheelchairAccess,
        totalBeds: housingUnit.totalBeds,
        taken: bedsTaken.mapWith(Number),
      })
      .from(housingUnit)
      .where(where)
      .orderBy(asc(housingUnit.code))
      .limit(limit),
    db.$count(housingUnit, where),
  ])
  return { homes, total }
}

/** The homes `where` allows, and those named in `also`, by code. */
export async function* homesInStretches(
  where: SQL | undefined,
  also: readonly string[] = [],
): AsyncGenerator<MatchUnit[]> {
  const rows = await db
    .select({ id: housingUnit.id })
    .from(housingUnit)
    .where(also.length > 0 ? or(where, inArray(housingUnit.id, [...also])) : where)
    .orderBy(asc(housingUnit.code))
  for (let from = 0; from < rows.length; from += STRETCH) {
    const ids = rows.slice(from, from + STRETCH).map(({ id }) => id)
    yield await loadHomes(inArray(housingUnit.id, ids))
  }
}

/** The people `where` allows, newest first. */
export async function* peopleInStretches(where: SQL | undefined): AsyncGenerator<Resident[]> {
  const rows = await db
    .select({ id: resident.id })
    .from(resident)
    .where(where)
    .orderBy(desc(resident.createdAt))
  for (let from = 0; from < rows.length; from += STRETCH) {
    const ids = rows.slice(from, from + STRETCH).map(({ id }) => id)
    yield await db.query.resident.findMany({
      where: inArray(resident.id, ids),
      orderBy: [desc(resident.createdAt)],
    })
  }
}
