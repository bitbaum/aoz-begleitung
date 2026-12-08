'use server'

/**
 * Ticking a move-in checklist item (B11). Liegenschaften and Betreuung both
 * hold `placements:write`; the item list is config, a tick is one row.
 * Only a placement of the acting user's world can be ticked.
 */

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { db, moveInChecklistItem, placement } from '@/lib/db'
import { requirePermission } from '@/lib/auth'
import { logAudit } from '@/lib/audit'
import { idSchema } from '@/lib/validation/schemas'
import { isMoveInItemId } from '@/lib/config/move-in'
import { residentIdInWorld } from '@/lib/simulation/world'

export async function setMoveInItem(formData: FormData): Promise<void> {
  const user = await requirePermission('placements:write')
  const placementId = idSchema.safeParse(formData.get('placementId'))
  const item = String(formData.get('item') ?? '')
  const done = formData.get('done') === 'true'
  if (!placementId.success || !isMoveInItemId(item)) return

  const exists = await db.query.placement.findFirst({
    where: and(
      eq(placement.id, placementId.data),
      eq(placement.status, 'ACTIVE'),
      residentIdInWorld(user, placement.residentId),
    ),
    columns: { id: true, residentId: true },
  })
  if (!exists) return

  if (done) {
    const inserted = await db
      .insert(moveInChecklistItem)
      .values({ placementId: placementId.data, item, doneById: user.id })
      .onConflictDoNothing()
      .returning({ id: moveInChecklistItem.id })
    if (inserted.length === 0) return
  } else {
    const removed = await db
      .delete(moveInChecklistItem)
      .where(
        and(
          eq(moveInChecklistItem.placementId, placementId.data),
          eq(moveInChecklistItem.item, item),
        ),
      )
      .returning({ id: moveInChecklistItem.id })
    if (removed.length === 0) return
  }

  await logAudit({
    action: done ? 'CREATE' : 'DELETE',
    entity: 'MOVE_IN_CHECKLIST',
    entityId: placementId.data,
    userId: user.id,
    changes: { item, done },
  })
  revalidatePath('/move-ins')
  revalidatePath(`/residents/${exists.residentId}`)
  revalidatePath('/portal')
}
