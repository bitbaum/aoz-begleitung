'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { db, maintenanceRequest } from '@/lib/db'
import { and, desc, eq, gte, inArray } from 'drizzle-orm'
import {
  validateFormData,
  MaintenanceRequestInputSchema,
  MaintenanceStatusUpdateSchema,
  AssignMaintenanceSchema,
  readForm,
  refusal,
  type FormRefusal,
} from '@/lib/validation'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { DEFAULT_STATUSES, QUERY_LIMITS } from '@/lib/config/thresholds'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { requirePermission } from '@/lib/auth'
import { tellClient } from '@/lib/notices/client'
import { assertInWorld, assertSpotsOfUnit, unitIdInWorld } from '@/lib/simulation/world'

/**
 * These used to check `requireStaffAuth()` — signed in, nothing more — while
 * the nav gated the board on `maintenance:read`. A server action is the real
 * boundary: guarding the page and leaving the action open just means the hole
 * needs one more step to reach. Verified in production 2026-08-31 that a role
 * without either maintenance permission was offered every one of these buttons.
 *
 * Two worlds: a ticket belongs to its flat's world. Creating one checks the
 * flat and reporter are of the acting user's world; updates match only that
 * world's tickets (an other-world id behaves like an unknown one).
 */
/** Redirects when it worked; otherwise says why, so the report stays on the screen. */
export async function createMaintenanceRequest(formData: FormData): Promise<FormRefusal> {
  const user = await requirePermission('maintenance:write')
  const { data, refused } = readForm(
    MaintenanceRequestInputSchema,
    formData,
    ERROR_MESSAGES.MAINTENANCE_CREATE_ERROR,
  )
  if (refused) return refused
  await assertInWorld(user, {
    housingUnitIds: [data.housingUnitId],
    residentIds: [data.reportedById],
  })
  await assertSpotsOfUnit(data.housingUnitId, [data.spotId])

  try {
    const [request] = await db
      .insert(maintenanceRequest)
      .values({
        housingUnitId: data.housingUnitId,
        spotId: data.spotId || undefined,
        category: data.category,
        priority: data.priority,
        title: data.title,
        description: data.description,
        location: data.location,
        reportedById: data.reportedById || undefined,
        reporterName: data.reporterName,
        status: DEFAULT_STATUSES.maintenance,
      })
      .returning()

    await logAudit({
      action: 'CREATE',
      entity: 'MAINTENANCE',
      entityId: request.id,
      userId: user.id,
      changes: {
        category: data.category,
        priority: data.priority,
        title: data.title,
      },
    })
  } catch (error) {
    logger.errorWithCause('Failed to create maintenance request', error, {
      housingUnitId: data.housingUnitId,
    })
    return refusal(ERROR_MESSAGES.MAINTENANCE_CREATE_ERROR)
  }

  revalidatePath('/maintenance')
  revalidatePath(`/housing/${data.housingUnitId}`)
  redirect('/maintenance')
}

export async function updateMaintenanceStatus(formData: FormData): Promise<void> {
  const user = await requirePermission('maintenance:write')
  const data = validateFormData(MaintenanceStatusUpdateSchema, formData)

  try {
    const updateData: Partial<typeof maintenanceRequest.$inferInsert> = { status: data.status }

    // Set timestamps based on status
    if (data.status === 'ASSIGNED' && data.assignedTo) {
      updateData.assignedTo = data.assignedTo
      updateData.assignedAt = new Date()
    }
    if (data.status === 'IN_PROGRESS') {
      updateData.startedAt = new Date()
    }
    if (data.status === 'COMPLETED') {
      updateData.completedAt = new Date()
      if (data.resolution) updateData.resolution = data.resolution
      if (data.cost !== null && data.cost !== undefined) updateData.cost = data.cost
    }
    // A refusal without a reason is a report that silently ends.
    if (data.status === 'CANCELLED' && data.resolution) updateData.resolution = data.resolution
    if (data.notes) updateData.notes = data.notes

    const [request] = await db
      .update(maintenanceRequest)
      .set(updateData)
      .where(
        and(
          eq(maintenanceRequest.id, data.requestId),
          unitIdInWorld(user, maintenanceRequest.housingUnitId),
        ),
      )
      .returning({
        housingUnitId: maintenanceRequest.housingUnitId,
        reportedById: maintenanceRequest.reportedById,
      })
    // A missing request is an error, not a silent success
    if (!request) throw new Error(ERROR_MESSAGES.MAINTENANCE_STATUS_UPDATE_ERROR)

    await logAudit({
      action: 'UPDATE',
      entity: 'MAINTENANCE',
      entityId: data.requestId,
      userId: user.id,
      changes: { status: data.status, ...updateData },
    })

    if (data.status === 'COMPLETED' || data.status === 'CANCELLED') {
      after(() => tellClient(request.reportedById, 'REPORT', data.requestId))
    }

    revalidatePath('/maintenance')
    revalidatePath(`/maintenance/${data.requestId}`)
    revalidatePath(`/housing/${request.housingUnitId}`)
  } catch (error) {
    logger.errorWithCause('Failed to update maintenance status', error, {
      requestId: data.requestId,
    })
    throw new Error(ERROR_MESSAGES.MAINTENANCE_STATUS_UPDATE_ERROR)
  }
}

export async function assignMaintenanceRequest(formData: FormData): Promise<void> {
  const user = await requirePermission('maintenance:write')
  const { requestId, assignedTo } = validateFormData(AssignMaintenanceSchema, formData)

  try {
    const [request] = await db
      .update(maintenanceRequest)
      .set({
        status: 'ASSIGNED',
        assignedTo,
        assignedAt: new Date(),
      })
      .where(
        and(
          eq(maintenanceRequest.id, requestId),
          unitIdInWorld(user, maintenanceRequest.housingUnitId),
        ),
      )
      .returning({ housingUnitId: maintenanceRequest.housingUnitId })
    // A missing request is an error, not a silent success
    if (!request) throw new Error(ERROR_MESSAGES.MAINTENANCE_ASSIGN_ERROR)

    await logAudit({
      action: 'UPDATE',
      entity: 'MAINTENANCE',
      entityId: requestId,
      userId: user.id,
      changes: { status: 'ASSIGNED', assignedTo },
    })

    revalidatePath('/maintenance')
    revalidatePath(`/maintenance/${requestId}`)
    revalidatePath(`/housing/${request.housingUnitId}`)
  } catch (error) {
    logger.errorWithCause('Failed to assign maintenance request', error, { requestId })
    throw new Error(ERROR_MESSAGES.MAINTENANCE_ASSIGN_ERROR)
  }
}

export async function getMaintenanceStats() {
  const user = await requirePermission('maintenance:read')
  const inWorld = unitIdInWorld(user, maintenanceRequest.housingUnitId)
  const [open, assigned, inProgress, onHold, completedThisMonth] = await Promise.all([
    db.$count(maintenanceRequest, and(inWorld, eq(maintenanceRequest.status, 'OPEN'))),
    db.$count(maintenanceRequest, and(inWorld, eq(maintenanceRequest.status, 'ASSIGNED'))),
    db.$count(maintenanceRequest, and(inWorld, eq(maintenanceRequest.status, 'IN_PROGRESS'))),
    db.$count(maintenanceRequest, and(inWorld, eq(maintenanceRequest.status, 'ON_HOLD'))),
    db.$count(
      maintenanceRequest,
      and(
        inWorld,
        eq(maintenanceRequest.status, 'COMPLETED'),
        gte(maintenanceRequest.completedAt, new Date(new Date().setDate(1))),
      ),
    ),
  ])

  const urgent = await db.$count(
    maintenanceRequest,
    and(
      inWorld,
      eq(maintenanceRequest.priority, 'URGENT'),
      inArray(maintenanceRequest.status, ['OPEN', 'ASSIGNED']),
    ),
  )

  return {
    open,
    assigned,
    inProgress,
    onHold,
    completedThisMonth,
    urgent,
    active: open + assigned + inProgress + onHold,
  }
}

export async function getHousingUnitMaintenance(housingUnitId: string) {
  const user = await requirePermission('maintenance:read')
  return db.query.maintenanceRequest.findMany({
    where: and(
      eq(maintenanceRequest.housingUnitId, housingUnitId),
      unitIdInWorld(user, maintenanceRequest.housingUnitId),
    ),
    with: {
      spot: true,
      reportedBy: { columns: { id: true, code: true } },
    },
    orderBy: [desc(maintenanceRequest.createdAt)],
    limit: QUERY_LIMITS.unitHistory,
  })
}
