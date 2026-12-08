import { NextRequest, NextResponse } from 'next/server'
import { and, eq, isNull } from 'drizzle-orm'
import { db, householdTask } from '@/lib/db'
import { requireStaffAuth } from '@/lib/auth'
import { unitIdInWorld } from '@/lib/simulation/world'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { archiveTask, editTask, EditRefused } from '@/lib/chores/edit'
import { taskEditSchema } from '@/lib/chores/validation'

/**
 * Staff editing or archiving a household task — the same edit the people in
 * the flat can make, recorded the same way, with the staff member as author.
 * A task of the other world answers 404: a persona never edits a real flat.
 */
async function staffTask(id: string) {
  const staff = await requireStaffAuth()
  const task = await db.query.householdTask.findFirst({
    where: and(
      eq(householdTask.id, id),
      isNull(householdTask.archivedAt),
      unitIdInWorld(staff, householdTask.housingUnitId),
    ),
  })
  return { staff, task }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  let found
  try {
    found = await staffTask(id)
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  if (!found.task) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.TASK_NOT_FOUND },
      { status: 404 },
    )
  }
  const parsed = taskEditSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }
  try {
    const result = await editTask(found.task, parsed.data, { staffId: found.staff.id })
    await logAudit({
      action: 'UPDATE',
      entity: 'HOUSEHOLD_TASK',
      entityId: id,
      changes: { changed: result.changed, by: found.staff.name },
    })
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    if (error instanceof EditRefused) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
        { status: 400 },
      )
    }
    logger.errorWithCause('Failed to edit household task as staff', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  let found
  try {
    found = await staffTask(id)
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  if (!found.task) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.TASK_NOT_FOUND },
      { status: 404 },
    )
  }
  try {
    await archiveTask(found.task, { staffId: found.staff.id })
    await logAudit({
      action: 'UPDATE',
      entity: 'HOUSEHOLD_TASK',
      entityId: id,
      changes: { action: 'archived', by: found.staff.name },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    logger.errorWithCause('Failed to archive household task as staff', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}
