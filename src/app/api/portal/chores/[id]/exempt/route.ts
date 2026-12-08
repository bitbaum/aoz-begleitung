import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getPortalAuth } from '@/lib/portal-auth'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { EditRefused, exemptFromRound } from '@/lib/chores/edit'

const bodySchema = z.object({ roundId: z.string().min(1).max(64) })

/**
 * "Diesmal nicht": the holder of an open round (ill, away for a day) hands it
 * on. It goes to the next fair person; the holder's balance is untouched.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getPortalAuth()
  if (!auth) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  await params
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }
  try {
    // Scoped to the caller's flat and to rounds they hold — see exemptFromRound.
    await exemptFromRound(parsed.data.roundId, auth.placement.housingUnitId, auth.resident.id, {
      residentId: auth.resident.id,
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof EditRefused) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS },
        { status: 403 },
      )
    }
    logger.errorWithCause('Failed to exempt from chore round', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_FAILED }, { status: 500 })
  }
}
