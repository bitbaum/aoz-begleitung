import { NextResponse } from 'next/server'
import { clearSessionCookie, getCurrentUser } from '@/lib/auth'
import { logger } from '@/lib/logger'

export async function POST() {
  try {
    // A /demo persona goes back to /demo to pick the next role; read before
    // the session ends.
    const persona = (await getCurrentUser())?.isSimulated === true
    // Clear both staff and resident cookies on logout
    await clearSessionCookie(true)
    return NextResponse.json({ success: true, next: persona ? '/demo' : '/login' })
  } catch (error) {
    logger.errorWithCause('Logout failed', error)
    return NextResponse.json(
      { success: false, error: 'Ein Fehler ist aufgetreten' },
      { status: 500 },
    )
  }
}
