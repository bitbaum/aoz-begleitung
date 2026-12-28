import { and, eq } from 'drizzle-orm'
import { db, staffUnit, user } from '@/lib/db'
import { getCareTeam } from '@/lib/actions/care'
import { getPortalAuth, getPortalResident } from '@/lib/portal-auth'
import { holderOf } from '@/lib/config/desks'
import type { HelperInputs } from '@/lib/config/who-helps'

/**
 * The signed-in client's helpers: their care team, plus the Liegenschaften
 * staff assigned to their own flat. Only the reader's own team and own flat
 * are read, so it stays in their world by construction. Null when nobody is
 * signed in.
 */
export async function loadMyHelpers(): Promise<HelperInputs | null> {
  const me = await getPortalResident()
  if (!me) return null
  const auth = await getPortalAuth()

  const [seats, property] = await Promise.all([
    getCareTeam(me.id),
    auth
      ? db
          .select({ staffId: user.id, name: user.name })
          .from(staffUnit)
          .innerJoin(user, eq(user.id, staffUnit.staffId))
          .where(
            and(
              eq(staffUnit.housingUnitId, auth.placement.housingUnitId),
              eq(user.role, holderOf('LIEGENSCHAFTEN')),
              eq(user.active, true),
            ),
          )
          .orderBy(user.name)
      : Promise.resolve([]),
  ])
  return { seats, unitProperty: property }
}
