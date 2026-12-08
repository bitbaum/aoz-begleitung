import { NextRequest, NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { db, householdTask } from '@/lib/db'
import { getPortalAuth } from '@/lib/portal-auth'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { answerSwap, EditRefused } from '@/lib/chores/edit'
import { swapAnswerSchema } from '@/lib/chores/validation'

/**
 * Answer a "Kannst du übernehmen?". Only the person asked (or anyone in the
 * flat, for an ask to everyone) may answer; accepting moves the open round.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; requestId: string }> },
) {
  const auth = await getPortalAuth()
  if (!auth) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  const { id, requestId } = await params
  const parsed = swapAnswerSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }
  try {
    // The task must be in the caller's flat; answerSwap then scopes the
    // request and the round to that task.
    const task = await db.query.householdTask.findFirst({
      where: and(
        eq(householdTask.id, id),
        eq(householdTask.housingUnitId, auth.placement.housingUnitId),
      ),
      columns: { id: true },
    })
    if (!task) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.TASK_NOT_FOUND },
        { status: 404 },
      )
    }
    const outcome = await answerSwap(
      requestId,
      id,
      auth.placement.housingUnitId,
      auth.resident.id,
      parsed.data.answer,
    )
    return NextResponse.json({ success: true, data: { outcome } })
  } catch (error) {
    if (error instanceof EditRefused) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS },
        { status: 403 },
      )
    }
    logger.errorWithCause('Failed to answer chore swap', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}
