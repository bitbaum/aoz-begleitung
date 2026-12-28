/**
 * Which clients a long list shows, decided in the database.
 *
 * The page needs thirty people out of possibly a hundred thousand. The order
 * and the numbers are worked out where the rows are; only the thirty are read.
 */
import { desc, eq, sql, type SQL } from 'drizzle-orm'
import { db, resident } from '@/lib/db'
import { daysSinceSeen, intervalDays, lastSeen } from '@/lib/residents/check-ins'
import { residentSearchFields, searchText } from '@/lib/search/text-search'
import { RESIDENT_NAME_SELECT } from '@/lib/utils/resident-name'

/**
 * The ids to show, most urgent first: days a check-in is overdue, then people
 * without a room, then the newest.
 */
export async function mostUrgentResidents(
  where: SQL | undefined,
  limit: number,
  now: Date,
): Promise<string[]> {
  const daysSince = daysSinceSeen(now)
  const rows = await db
    .with(lastSeen)
    .select({ id: resident.id })
    .from(resident)
    .leftJoin(lastSeen, eq(lastSeen.residentId, resident.id))
    .where(where)
    .orderBy(
      desc(sql`${daysSince} - ${intervalDays}`),
      desc(sql`${lastSeen.at} is null`),
      desc(resident.createdAt),
      resident.id,
    )
    .limit(limit)
  return rows.map(({ id }) => id)
}

/** Everyone the typed text finds among the people `where` allows, best match first. */
export async function searchResidents(where: SQL | undefined, q: string): Promise<string[]> {
  const people = await db.select(RESIDENT_COLUMNS).from(resident).where(where)
  return searchText(
    people,
    q,
    residentSearchFields((person) => person),
  ).map(({ id }) => id)
}

const RESIDENT_COLUMNS = {
  id: resident.id,
  code: resident.code,
  displayName: resident.displayName,
} satisfies Record<keyof typeof RESIDENT_NAME_SELECT, unknown>

/** Rows in the order of the ids they were asked for. */
export function inOrderOf<T extends { id: string }>(ids: readonly string[], rows: readonly T[]) {
  const byId = new Map(rows.map((row) => [row.id, row]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}
