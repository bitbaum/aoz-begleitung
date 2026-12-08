/**
 * The agenda as one chronological list: house events and dated activities
 * interleaved by when they happen, so «Was ist diese Woche los?» is answered
 * top to bottom instead of across two sections.
 *
 * Pure (no DB, no Next): the page hands in what it loaded.
 *
 *   dated    — every upcoming house event, and every activity with a start
 *              date from today on, ascending. Same moment: the house first,
 *              because it is closer.
 *   ongoing  — activities without a date, or already running (a weekly
 *              course that started last month): they are not «when», they
 *              are «whenever», so they follow the dated list.
 */

export type AgendaEntry<H, C> =
  { kind: 'house'; at: Date; item: H } | { kind: 'city'; at: Date; item: C }

export interface AgendaTimeline<H, C> {
  dated: AgendaEntry<H, C>[]
  ongoing: C[]
}

/** Midnight at the start of `now`'s day, in UTC — a day boundary, not a clock. */
function startOfDay(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
}

export function agendaTimeline<H extends { startsAt: Date }, C extends { startsAt: Date | null }>(
  house: readonly H[],
  city: readonly C[],
  now: Date,
): AgendaTimeline<H, C> {
  const today = startOfDay(now)
  const dated: AgendaEntry<H, C>[] = house.map((item) => ({
    kind: 'house' as const,
    at: item.startsAt,
    item,
  }))
  const ongoing: C[] = []
  for (const item of city) {
    if (item.startsAt && item.startsAt.getTime() >= today) {
      dated.push({ kind: 'city', at: item.startsAt, item })
    } else {
      ongoing.push(item)
    }
  }
  dated.sort((a, b) => {
    const diff = a.at.getTime() - b.at.getTime()
    if (diff !== 0) return diff
    return a.kind === b.kind ? 0 : a.kind === 'house' ? -1 : 1
  })
  return { dated, ongoing }
}

/** A calendar-day key in Zurich time, to put a heading above each day. */
export function zurichDayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Zurich',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}
