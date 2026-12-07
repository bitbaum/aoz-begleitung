import { logAudit } from '@/lib/audit'

/** Record an inspection a moving person's room opened. No-op if none was opened. */
export async function auditMoveOutInspection(
  inspectionId: string | null,
  placementId: string,
  userId: string,
): Promise<void> {
  if (!inspectionId) return
  await logAudit({
    action: 'CREATE',
    entity: 'INSPECTION',
    entityId: inspectionId,
    userId,
    changes: { kind: 'MOVE_OUT', status: 'TO_SCHEDULE', sourcePlacementId: placementId },
    reason: 'Automatisch beim Auszug eröffnet',
  })
}
