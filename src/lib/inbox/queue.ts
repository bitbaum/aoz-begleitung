/**
 * How a desk reads its queues: the rows that have waited longest, and how many
 * there are in all.
 *
 * Nobody works through ten thousand rows on a start page, but the number beside
 * the queue has to be true. So the database sorts and counts, and only a
 * page's worth travels.
 */
import { sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

/** More than a colleague clears in a day, little enough to load on every page. */
export const DESK_QUEUE = 100

export interface QueuePage {
  limit: number
  /** The person whose page is open: their rows come first, however long others wait. */
  about?: string | null
}

export interface Queue<T> {
  rows: T[]
  total: number
}

export const NO_QUEUE = { rows: [], total: 0 } satisfies Queue<never>

/** Select this beside the columns: the number of rows before `limit`. */
export const totalRows = sql<number>`count(*) over()`.mapWith(Number)

/** Sort by this first. */
export function firstAbout(page: QueuePage, residentId: PgColumn): SQL[] {
  return page.about ? [sql`${residentId} = ${page.about} desc`] : []
}

/** The answer of a query that selected `totalRows`. */
export function queueOf<Row extends { total: number }, T>(
  rows: readonly Row[],
  map: (row: Omit<Row, 'total'>) => T,
): Queue<T> {
  return {
    rows: rows.map((row) => map(withoutTotal(row))),
    total: rows[0]?.total ?? 0,
  }
}

/** The row alone; the total belongs to the queue. */
function withoutTotal<Row extends { total: number }>({ total, ...row }: Row): Omit<Row, 'total'> {
  void total
  return row
}

/** A queue that had to be worked out in full. */
export function cutTo<T>(page: QueuePage, all: readonly T[]): Queue<T> {
  return { rows: all.slice(0, page.limit), total: all.length }
}
