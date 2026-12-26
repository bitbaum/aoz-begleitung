import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { endSharedSession } from '@/lib/auth/shared/session'
import { logger } from '@/lib/logger'

export async function POST() {
  try {
    // A /demo persona goes back to /demo to pick the next role; read before
    // the session ends.
    const persona = (await getCurrentUser())?.isSimulated === true
    await endSharedSession()
    return NextResponse.json({ success: true, next: persona ? '/demo' : '/login' })
  } catch (error) {
    logger.errorWithCause('Logout failed', error)
    return NextResponse.json(
      { success: false, error: 'Ein Fehler ist aufgetreten' },
      { status: 500 },
    )
  }
}
