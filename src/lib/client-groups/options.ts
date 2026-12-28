/**
 * Loads the data the dynamic filter options are built from (units, staff).
 * I/O only — the options themselves are declared in `config/client-filters.ts`.
 */

import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { careAssignment, db, housingUnit, placement, user } from '@/lib/db'
import { unitScopeFilter, type SiteCapabilities } from '@/lib/auth/site-access'
import type { ClientFilterOptionSources } from '@/lib/config/client-filters'

/** More than this nobody scrolls through; the list itself finds a home by name. */
const UNIT_OPTIONS = 300

export async function loadClientFilterOptionSources(
  viewer: SiteCapabilities | null,
  viewerHasCaseload: boolean,
  chosenUnit?: string,
): Promise<ClientFilterOptionSources> {
  const [units, staff] = await Promise.all([
    db
      .select({ id: housingUnit.id, code: housingUnit.code, nickname: housingUnit.nickname })
      .from(housingUnit)
      .where(
        and(
          viewer ? (unitScopeFilter(viewer) ?? undefined) : undefined,
          inArray(
            housingUnit.id,
            db
              .select({ id: placement.housingUnitId })
              .from(placement)
              .where(eq(placement.status, 'ACTIVE')),
          ),
        ),
      )
      // The one already chosen first, so it is among them however many there are.
      .orderBy(
        ...(chosenUnit ? [sql`${housingUnit.id} = ${chosenUnit} desc`] : []),
        asc(housingUnit.code),
      )
      .limit(UNIT_OPTIONS),
    db
      .select({ id: user.id, name: user.name })
      .from(user)
      // Colleagues who have left stay in the list while they still hold a seat:
      // their clients are the ones to hand over.
      .where(inArray(user.id, db.select({ id: careAssignment.staffId }).from(careAssignment)))
      .orderBy(asc(user.name)),
  ])
  return { units, staff, viewerHasCaseload }
}
