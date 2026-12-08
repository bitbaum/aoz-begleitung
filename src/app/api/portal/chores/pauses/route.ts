import { NextRequest, NextResponse } from 'next/server'
import { getPortalAuth } from '@/lib/portal-auth'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { addPause, EditRefused, endPause } from '@/lib/chores/edit'
import { pauseSchema } from '@/lib/chores/validation'

/**
 * "Abwesend bis …" for oneself. Staff set it for anyone (`/api/chores/pauses`);
 * a resident only for themself, so nobody can put a flatmate on leave.
 */
export async function POST(request: NextRequest) {
  const auth = await getPortalAuth()
  if (!auth) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  const parsed = pauseSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success || (parsed.data.residentId && parsed.data.residentId !== auth.resident.id)) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }
  try {
    await addPause(
      auth.placement.housingUnitId,
      { ...parsed.data, residentId: auth.resident.id },
      { residentId: auth.resident.id },
    )
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof EditRefused) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
        { status: 400 },
      )
    }
    logger.errorWithCause('Failed to add chore pause', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}

/** "Bin zurück": end one's own pause today. */
export async function DELETE(request: NextRequest) {
  const auth = await getPortalAuth()
  if (!auth) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  const pauseId = request.nextUrl.searchParams.get('id')
  if (!pauseId) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }
  try {
    await endPause(pauseId, auth.placement.housingUnitId, auth.resident.id)
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof EditRefused) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS },
        { status: 403 },
      )
    }
    logger.errorWithCause('Failed to end chore pause', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}
