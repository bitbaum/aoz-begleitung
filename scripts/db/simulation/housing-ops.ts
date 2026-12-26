/**
 * Simulation hook for housing operations (stream S3).
 *
 * `simulateHousingOps(ctx)` is called by the simulation runner with the
 * SIMULATED rows it created — never real ones — and adds invented
 * inspections (some booked, some done with findings and the repairs they
 * opened) and move-in checklist ticks. All row building is pure and tested in
 * `src/lib/housing-ops/simulation.ts`; this file only inserts.
 *
 * Idempotent: inspection, finding and repair ids are deterministic
 * (`sim-insp-<unit>-<n>`, …), so a second run moves the same rows along.
 */

import { and, eq, inArray, or } from 'drizzle-orm'
import {
  type db as appDb,
  inspection,
  inspectionFinding,
  maintenanceRequest,
  moveInChecklistItem,
  placement,
} from '@/lib/db'
import { buildSimulatedInspections, buildSimulatedMoveInTicks } from '@/lib/housing-ops/simulation'
import { simId, type SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

/**
 * Deterministic ids for the inspections a build returns: numbered per unit, so
 * a change in one unit's rows never shifts another unit's ids.
 */
export function inspectionIds(rows: readonly { values: { housingUnitId: string } }[]): string[] {
  const perUnit = new Map<string, number>()
  return rows.map((row) => {
    const n = (perUnit.get(row.values.housingUnitId) ?? 0) + 1
    perUnit.set(row.values.housingUnitId, n)
    return simId('insp', row.values.housingUnitId, n)
  })
}

export interface HousingOpsSimulationContext {
  db: typeof appDb
  units: { id: string }[]
  residents: { id: string }[]
  users: { id: string; role: string }[]
  seed?: number
  now?: Date
}

export async function simulateHousingOps(ctx: HousingOpsSimulationContext) {
  const now = ctx.now ?? new Date()
  const placements =
    ctx.residents.length === 0
      ? []
      : await ctx.db
          .select({ id: placement.id, startDate: placement.startDate })
          .from(placement)
          .where(
            and(
              inArray(
                placement.residentId,
                ctx.residents.map((r) => r.id),
              ),
              eq(placement.status, 'ACTIVE'),
            ),
          )

  const input = { units: ctx.units, users: ctx.users, placements, now, seed: ctx.seed }
  const inspections = buildSimulatedInspections(input)
  const ticks = buildSimulatedMoveInTicks(input)

  const ids = inspectionIds(inspections)

  let findings = 0
  let repairs = 0
  await ctx.db.transaction(async (tx) => {
    for (const [index, row] of inspections.entries()) {
      const inspectionId = ids[index]
      await tx
        .insert(inspection)
        .values({ ...row.values, id: inspectionId })
        // The world is relative to today, so a later seed moves it along.
        .onConflictDoUpdate({ target: inspection.id, set: row.values })
      for (const [n, finding] of row.findings.entries()) {
        let maintenanceRequestId: string | null = null
        if (finding.repair) {
          maintenanceRequestId = simId('repair', inspectionId, n + 1)
          await tx
            .insert(maintenanceRequest)
            .values({ ...finding.repair, id: maintenanceRequestId })
            .onConflictDoUpdate({ target: maintenanceRequest.id, set: finding.repair })
          repairs++
        }
        await tx
          .insert(inspectionFinding)
          .values({
            id: simId('finding', inspectionId, n + 1),
            inspectionId,
            description: finding.description,
            location: finding.location,
            needsRepair: finding.needsRepair,
            category: finding.category,
            maintenanceRequestId,
          })
          .onConflictDoUpdate({ target: inspectionFinding.id, set: { maintenanceRequestId } })
        findings++
      }
    }
    if (ticks.length > 0) {
      await tx.insert(moveInChecklistItem).values(ticks).onConflictDoNothing()
    }
  })

  return { inspections: inspections.length, findings, repairs, checklistTicks: ticks.length }
}

/**
 * `--reset` for S3, children first. Everything here also cascades from the
 * simulated unit or placement; the explicit steps keep the reset correct if a
 * cascade is ever relaxed. Inspections on REAL units are never touched, even
 * when a simulated inspector was assigned (that FK is `set null`).
 */
export function housingOpsResetSteps(db: SimulationDb): ResetStep[] {
  const sim = simulatedParents(db)
  const simInspections = db
    .select({ id: inspection.id })
    .from(inspection)
    .where(inArray(inspection.housingUnitId, sim.units))
  const simPlacements = db
    .select({ id: placement.id })
    .from(placement)
    .where(
      or(inArray(placement.residentId, sim.residents), inArray(placement.housingUnitId, sim.units)),
    )
  return [
    {
      label: 'inspection findings',
      query: db
        .delete(inspectionFinding)
        .where(inArray(inspectionFinding.inspectionId, simInspections)),
    },
    {
      label: 'inspections',
      query: db.delete(inspection).where(inArray(inspection.housingUnitId, sim.units)),
    },
    {
      label: 'repairs in simulated flats',
      query: db
        .delete(maintenanceRequest)
        .where(inArray(maintenanceRequest.housingUnitId, sim.units)),
    },
    {
      label: 'move-in checklist ticks',
      query: db
        .delete(moveInChecklistItem)
        .where(inArray(moveInChecklistItem.placementId, simPlacements)),
    },
  ]
}
