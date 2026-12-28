/**
 * Freizeit filters for the portal activities page.
 *
 * Pure, applied to the already-published list. The cost filter answers the
 * question a client actually asks — "can I afford it?" — so each level
 * includes the cheaper ones: "under CHF 10" includes free offers, and "with a
 * discount card" includes any offer that names a card it accepts.
 *
 * Distance from home (geo-kit, B16) is not here yet; the town filter is the
 * honest stand-in until it is.
 */

import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import type { ActivityRecord } from '@/lib/config/activities'

export const FREIZEIT_COST_FILTERS = ['FREE', 'UNDER_10', 'DISCOUNT_CARD'] as const
export type FreizeitCostFilter = (typeof FREIZEIT_COST_FILTERS)[number]

export interface FreizeitFilter {
  cost?: FreizeitCostFilter
  town?: string
  language?: string
  /** Only offers that run at some point in the 7 days starting `now`. */
  thisWeek?: boolean
}

export function isFreizeitCostFilter(value: string | undefined): value is FreizeitCostFilter {
  return !!value && (FREIZEIT_COST_FILTERS as readonly string[]).includes(value)
}

type FilterableActivity = Pick<
  ActivityRecord,
  'cost' | 'town' | 'languages' | 'discountCards' | 'startsAt' | 'endsAt'
>

function matchesCost(activity: FilterableActivity, cost: FreizeitCostFilter): boolean {
  switch (cost) {
    case 'FREE':
      return activity.cost === 'FREE'
    case 'UNDER_10':
      return activity.cost === 'FREE' || activity.cost === 'UNDER_10'
    case 'DISCOUNT_CARD':
      return (
        activity.cost === 'DISCOUNT_CARD' ||
        activity.cost === 'REDUCED' ||
        (activity.discountCards ?? []).length > 0
      )
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * An offer with no dates is ongoing (a weekly language café), so it runs this
 * week. One with dates runs this week when its span overlaps the next 7 days.
 */
export function runsThisWeek(
  activity: Pick<ActivityRecord, 'startsAt' | 'endsAt'>,
  now: Date,
): boolean {
  const weekEnd = new Date(now.getTime() + 7 * DAY_MS)
  const starts = activity.startsAt ? new Date(activity.startsAt) : null
  const ends = activity.endsAt ? new Date(activity.endsAt) : null
  if (starts && starts > weekEnd) return false
  if (ends && ends < now) return false
  return true
}

function sameTown(a: string | null, b: string): boolean {
  return (a ?? '').trim().toLowerCase() === b.trim().toLowerCase()
}

export function filterFreizeit<T extends FilterableActivity>(
  activities: readonly T[],
  filter: FreizeitFilter,
  now: Date,
): T[] {
  return activities.filter((activity) => {
    if (filter.cost && !matchesCost(activity, filter.cost)) return false
    if (filter.town && !sameTown(activity.town, filter.town)) return false
    if (filter.language && !(activity.languages ?? []).includes(filter.language)) return false
    if (filter.thisWeek && !runsThisWeek(activity, now)) return false
    return true
  })
}

/** The towns offers are in, for the filter row. Sorted, de-duplicated, case-insensitive. */
export function freizeitTowns(activities: readonly Pick<ActivityRecord, 'town'>[]): string[] {
  const byKey = new Map<string, string>()
  for (const { town } of activities) {
    const trimmed = town?.trim()
    if (trimmed && !byKey.has(trimmed.toLowerCase())) byKey.set(trimmed.toLowerCase(), trimmed)
  }
  return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, STAFF_LANGUAGE))
}
