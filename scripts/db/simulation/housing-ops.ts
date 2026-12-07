/**
 * Simulation hook for housing operations (stream S3).
 *
 * `simulateHousingOps(ctx)` is called by the simulation runner with the
 * SIMULATED rows it created — never real ones — and adds invented
 * inspections (some booked, some done with findings and the repairs they
 * opened) and move-in checklist ticks. All row building is pure and tested in
 * `src/lib/housing-ops/simulation.ts`; this file only inserts.
 */

import { and, eq, inArray } from 'drizzle-orm'
import {
  type db as appDb,
  inspection,
  inspectionFinding,
  maintenanceRequest,
  moveInChecklistItem,
  placement,
} from '@/lib/db'
import { buildSimulatedInspections, buildSimulatedMoveInTicks } from '@/lib/housing-ops/simulation'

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

  let findings = 0
  let repairs = 0
  await ctx.db.transaction(async (tx) => {
    for (const row of inspections) {
      const [created] = await tx
        .insert(inspection)
        .values(row.values)
        .returning({ id: inspection.id })
      for (const finding of row.findings) {
        let maintenanceRequestId: string | null = null
        if (finding.repair) {
          const [repair] = await tx
            .insert(maintenanceRequest)
            .values({
              ...finding.repair,
              reporterName: finding.repair.reporterName.replace('simulated', created.id),
            })
            .returning({ id: maintenanceRequest.id })
          maintenanceRequestId = repair.id
          repairs++
        }
        await tx.insert(inspectionFinding).values({
          inspectionId: created.id,
          description: finding.description,
          location: finding.location,
          needsRepair: finding.needsRepair,
          category: finding.category,
          maintenanceRequestId,
        })
        findings++
      }
    }
    if (ticks.length > 0) {
      await tx.insert(moveInChecklistItem).values(ticks).onConflictDoNothing()
    }
  })

  return { inspections: inspections.length, findings, repairs, checklistTicks: ticks.length }
}
