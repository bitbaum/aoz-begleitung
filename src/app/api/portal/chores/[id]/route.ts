import {
  db,
  householdTask,
  taskCompletion,
  taskAttentionFlag,
  taskRequest,
  placement,
} from '@/lib/db'
import { eq, and, ne, desc, isNull } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { getPortalAuth } from '@/lib/portal-auth'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { QUERY_LIMITS } from '@/lib/config/thresholds'
import { logAudit } from '@/lib/audit'
import { taskEditSchema } from '@/lib/chores/validation'
import { archiveTask, editTask, EditRefused } from '@/lib/chores/edit'

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getPortalAuth()
  if (!auth) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }

  const { id } = await params

  try {
    const task = await db.query.householdTask.findFirst({
      where: and(
        eq(householdTask.id, id),
        eq(householdTask.housingUnitId, auth.placement.housingUnitId),
      ),
      with: {
        createdByResident: { columns: { id: true, code: true } },
        completions: {
          orderBy: [desc(taskCompletion.completedAt)],
          limit: QUERY_LIMITS.choreHistory,
          with: { completedBy: { columns: { id: true, code: true } } },
        },
        attentionFlags: {
          orderBy: [desc(taskAttentionFlag.createdAt)],
          with: { flaggedBy: { columns: { id: true, code: true } } },
        },
        requests: {
          orderBy: [desc(taskRequest.createdAt)],
          with: {
            requestedBy: { columns: { id: true, code: true } },
            requestedResident: { columns: { id: true, code: true } },
          },
        },
      },
    })

    if (!task) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.TASK_NOT_FOUND },
        { status: 404 },
      )
    }

    // Get roommates for request form
    const roommates = await db.query.placement.findMany({
      where: and(
        eq(placement.housingUnitId, auth.placement.housingUnitId),
        eq(placement.status, 'ACTIVE'),
        ne(placement.residentId, auth.resident.id),
      ),
      columns: {},
      with: {
        resident: { columns: { id: true, code: true } },
      },
    })

    return NextResponse.json({
      success: true,
      data: {
        task,
        roommates: roommates.map((p) => p.resident),
        currentResidentId: auth.resident.id,
      },
    })
  } catch (error) {
    logger.errorWithCause('Failed to get household task detail', error)
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.TASK_LOAD_ERROR },
      { status: 500 },
    )
  }
}

/** The task, if it is in the caller's flat and not archived. */
async function ownTask(id: string, housingUnitId: string) {
  return db.query.householdTask.findFirst({
    where: and(
      eq(householdTask.id, id),
      eq(householdTask.housingUnitId, housingUnitId),
      isNull(householdTask.archivedAt),
    ),
  })
}

/**
 * Edit a task of one's own flat: title, instructions, checklist, frequency,
 * minutes, who takes part. Anyone living there may — the change is recorded
 * with their name in the flat's history, which is what keeps that honest.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getPortalAuth()
  if (!auth) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  const { id } = await params
  const parsed = taskEditSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }
  const task = await ownTask(id, auth.placement.housingUnitId)
  if (!task) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.TASK_NOT_FOUND },
      { status: 404 },
    )
  }
  try {
    const result = await editTask(task, parsed.data, { residentId: auth.resident.id })
    await logAudit({
      action: 'UPDATE',
      entity: 'HOUSEHOLD_TASK',
      entityId: id,
      changes: { changed: result.changed, by: auth.resident.code },
    })
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    if (error instanceof EditRefused) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
        { status: 400 },
      )
    }
    logger.errorWithCause('Failed to edit household task', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}

/** Deleting archives: completions and history stay, no new rounds. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await getPortalAuth()
  if (!auth) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  const { id } = await params
  const task = await ownTask(id, auth.placement.housingUnitId)
  if (!task) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.TASK_NOT_FOUND },
      { status: 404 },
    )
  }
  try {
    await archiveTask(task, { residentId: auth.resident.id })
    await logAudit({
      action: 'UPDATE',
      entity: 'HOUSEHOLD_TASK',
      entityId: id,
      changes: { action: 'archived', by: auth.resident.code },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    logger.errorWithCause('Failed to archive household task', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}
