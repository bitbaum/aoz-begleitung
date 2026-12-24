'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { and, eq, isNull } from 'drizzle-orm'
import { db, complaint } from '@/lib/db'
import { requirePermission } from '@/lib/auth'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { tellClient } from '@/lib/notices/client'
import { assertInWorld, inViewerWorld, WorldMismatchError } from '@/lib/simulation/world'

/**
 * Answering a complaint.
 *
 * `complaints:respond`, which no care role holds and `ALL_DOMAINS` does not
 * widen into — see role-policy.ts. A complaint about the Betreuung answered by
 * the Betreuung is not an answer.
 */
export async function respondToComplaint(formData: FormData): Promise<void> {
  const user = await requirePermission('complaints:respond')

  const complaintId = String(formData.get('complaintId') || '')
  const response = String(formData.get('response') || '').trim()

  if (!complaintId || response.length < 2) {
    throw new Error(ERROR_MESSAGES.INVALID_REQUEST)
  }

  // Same world as the page: the row carries its world (also when anonymous).
  const target = await db.query.complaint.findFirst({
    where: eq(complaint.id, complaintId),
    columns: { residentId: true, isSimulated: true },
  })
  if (!target) throw new Error(ERROR_MESSAGES.SAVE_ERROR)
  if (!inViewerWorld(user, target)) throw new WorldMismatchError()
  if (target.residentId) await assertInWorld(user, { residentIds: [target.residentId] })

  try {
    const [updated] = await db
      .update(complaint)
      .set({
        response,
        respondedAt: new Date(),
        respondedByUserId: user.id,
        status: 'ANSWERED',
      })
      .where(eq(complaint.id, complaintId))
      .returning({ id: complaint.id })
    // Prisma's update threw on a missing row; keep that path so a bad id still
    // surfaces as SAVE_ERROR instead of a silent no-op.
    if (!updated) throw new Error('Complaint not found')
  } catch (error) {
    // The complaint body and the answer are both about a person's treatment.
    // Neither goes to the logger.
    logger.errorWithCause('Failed to record complaint response', error, { complaintId })
    throw new Error(ERROR_MESSAGES.SAVE_ERROR)
  }

  after(() => tellClient(target.residentId, 'REPORT', complaintId))
  revalidatePath('/complaints')
  revalidatePath('/portal', 'layout')
}

/**
 * An anonymous complaint cannot be answered, but it can be read and dealt
 * with. Without this it stayed "open" for ever.
 */
export async function acknowledgeComplaint(formData: FormData): Promise<void> {
  const user = await requirePermission('complaints:respond')
  const complaintId = String(formData.get('complaintId') || '')
  const target = await db.query.complaint.findFirst({
    where: and(eq(complaint.id, complaintId), isNull(complaint.residentId)),
    columns: { isSimulated: true },
  })
  if (!target) throw new Error(ERROR_MESSAGES.INVALID_REQUEST)
  if (!inViewerWorld(user, target)) throw new WorldMismatchError()
  await db
    .update(complaint)
    .set({ respondedAt: new Date(), respondedByUserId: user.id, status: 'ANSWERED' })
    .where(and(eq(complaint.id, complaintId), eq(complaint.status, 'OPEN')))
  revalidatePath('/', 'layout')
}
