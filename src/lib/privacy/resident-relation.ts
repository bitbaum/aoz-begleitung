import { and, eq, inArray } from 'drizzle-orm'
import { db, housingUnit, placement } from '@/lib/db'

export interface ResidentRelation {
  /** Both hold an ACTIVE placement in the same unit (flat). */
  sharesUnit: boolean
  /** Both live in the same building (same non-empty `buildingCode`), or the same unit. */
  sharesBuilding: boolean
}

/**
 * How two residents live relative to each other — the input `canSeeProfile`
 * needs. One place, so the photo endpoint and the profile pages cannot answer
 * "are we neighbours?" differently.
 */
export async function residentRelation(
  viewerId: string,
  subjectId: string,
): Promise<ResidentRelation> {
  if (viewerId === subjectId) return { sharesUnit: true, sharesBuilding: true }

  const rows = await db
    .select({
      residentId: placement.residentId,
      unitId: placement.housingUnitId,
      buildingCode: housingUnit.buildingCode,
      isSimulated: housingUnit.isSimulated,
    })
    .from(placement)
    .innerJoin(housingUnit, eq(housingUnit.id, placement.housingUnitId))
    .where(
      and(eq(placement.status, 'ACTIVE'), inArray(placement.residentId, [viewerId, subjectId])),
    )

  const mine = rows.filter((row) => row.residentId === viewerId)
  const theirs = rows.filter((row) => row.residentId === subjectId)
  const sharesUnit = mine.some((a) => theirs.some((b) => a.unitId === b.unitId))
  const sharesBuilding =
    sharesUnit ||
    mine.some((a) =>
      theirs.some(
        (b) =>
          Boolean(a.buildingCode?.trim()) &&
          a.buildingCode === b.buildingCode &&
          // Never across worlds: a simulated flat may borrow a real building's
          // code, and a demo persona must not meet a real client through it.
          a.isSimulated === b.isSimulated,
      ),
    )
  return { sharesUnit, sharesBuilding }
}
