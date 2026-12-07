/**
 * POST /api/demo/sign-out — end a persona session and go back to /demo to
 * pick the next role. A session that is not a persona's is left alone.
 */
import { NextResponse } from 'next/server'
import { getAppUrl } from '@/lib/config/app-url'
import { getSharedIdentities, endSharedSession } from '@/lib/auth/shared/session'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'

export async function POST() {
  if (!sharedAuthEnabled()) return new NextResponse(null, { status: 404 })
  const identities = await getSharedIdentities()
  if (identities.staff?.isSimulated || identities.resident?.isSimulated) {
    await endSharedSession()
  }
  return NextResponse.redirect(new URL('/demo', getAppUrl()), 303)
}
