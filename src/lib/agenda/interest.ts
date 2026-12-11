import { and, count, eq, inArray } from 'drizzle-orm'
import { activityInterest, activityRecommendation, db, user } from '@/lib/db'
import { residentIdInWorld, type WorldViewer } from '@/lib/simulation/world'

export interface ActivityInterestView {
  /** The reader's own answer, if any. */
  mine: Map<string, 'GOING' | 'INTERESTED'>
  /** How many people (of the reader's world) said «Ich komme», per activity. A count, never names. */
  going: Map<string, number>
}

/**
 * The agenda's view of activity answers: the reader's own, and a count of
 * who is coming. Counts are taken within the reader's world, so a demo
 * persona's «Ich komme» never shows up for a real client, or the reverse.
 */
export async function activityInterestView(
  me: { id: string; isSimulated: boolean },
  activityIds: readonly string[],
): Promise<ActivityInterestView> {
  const view: ActivityInterestView = { mine: new Map(), going: new Map() }
  if (activityIds.length === 0) return view
  const world: WorldViewer = { isSimulated: me.isSimulated }

  const [mine, going] = await Promise.all([
    db
      .select({ activityId: activityInterest.activityId, status: activityInterest.status })
      .from(activityInterest)
      .where(
        and(
          eq(activityInterest.residentId, me.id),
          inArray(activityInterest.activityId, [...activityIds]),
        ),
      ),
    db
      .select({ activityId: activityInterest.activityId, n: count() })
      .from(activityInterest)
      .where(
        and(
          eq(activityInterest.status, 'GOING'),
          inArray(activityInterest.activityId, [...activityIds]),
          residentIdInWorld(world, activityInterest.residentId),
        ),
      )
      .groupBy(activityInterest.activityId),
  ])
  for (const row of mine) {
    if (row.status === 'GOING' || row.status === 'INTERESTED')
      view.mine.set(row.activityId, row.status)
  }
  for (const row of going) view.going.set(row.activityId, Number(row.n))
  return view
}

/**
 * Who on the team recommended which activity to me: activityId → their name
 * («Empfohlen von <Name>»). Only my own rows; a recommender whose account is
 * gone keeps the recommendation with no name.
 */
export async function myRecommendations(residentId: string): Promise<Map<string, string | null>> {
  const rows = await db
    .select({ activityId: activityRecommendation.activityId, name: user.name })
    .from(activityRecommendation)
    .leftJoin(user, eq(user.id, activityRecommendation.recommendedById))
    .where(eq(activityRecommendation.residentId, residentId))
  return new Map(rows.map((row) => [row.activityId, row.name]))
}
