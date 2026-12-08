import { NextRequest, NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { db, placement } from '@/lib/db'
import { requireStaffAuth } from '@/lib/auth'
import { assertInWorld, WorldMismatchError } from '@/lib/simulation/world'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { addPause, EditRefused, endPause } from '@/lib/chores/edit'
import { pauseSchema } from '@/lib/chores/validation'

/**
 * Staff recording "abwesend bis …", illness or an agreed exemption for a
 * resident — typically the person who is officially placed but not there.
 * The pause applies in the flat of their active placement.
 */
export async function POST(request: NextRequest) {
  let staff
  try {
    staff = await requireStaffAuth()
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  const parsed = pauseSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success || !parsed.data.residentId) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }
  const residentId = parsed.data.residentId
  try {
    await assertInWorld(staff, { residentIds: [residentId] })
    const active = await db.query.placement.findFirst({
      where: and(eq(placement.residentId, residentId), eq(placement.status, 'ACTIVE')),
      columns: { housingUnitId: true },
    })
    if (!active) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
        { status: 400 },
      )
    }
    await addPause(active.housingUnitId, { ...parsed.data, residentId }, { staffId: staff.id })
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof WorldMismatchError) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.RESIDENT_NOT_FOUND },
        { status: 404 },
      )
    }
    if (error instanceof EditRefused) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
        { status: 400 },
      )
    }
    logger.errorWithCause('Failed to add chore pause as staff', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}

/** End a pause early (`?id=…&unit=…`). */
export async function DELETE(request: NextRequest) {
  let staff
  try {
    staff = await requireStaffAuth()
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  const id = request.nextUrl.searchParams.get('id')
  const unit = request.nextUrl.searchParams.get('unit')
  if (!id || !unit) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }
  try {
    await assertInWorld(staff, { housingUnitIds: [unit] })
    await endPause(id, unit, null)
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof WorldMismatchError || error instanceof EditRefused) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.TASK_NOT_FOUND },
        { status: 404 },
      )
    }
    logger.errorWithCause('Failed to end chore pause as staff', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}
