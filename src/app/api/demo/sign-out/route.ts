/**
 * POST /api/demo/sign-out: leave the demo. Whoever came with an account of
 * their own is back in it; a visitor returns to /demo to pick the next role.
 * A session that is not a persona's is left alone.
 */
import { NextResponse } from 'next/server'
import { getAppUrl } from '@/lib/config/app-url'
import { getOwnAccount, getSharedIdentities, leaveView } from '@/lib/auth/shared/session'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'

async function isBackInOwnAccount(): Promise<boolean> {
  const { staff, resident } = await getSharedIdentities()
  if (staff?.isSimulated || resident?.isSimulated) return leaveView()
  return (await getOwnAccount()) !== null
}

export async function POST() {
  if (!sharedAuthEnabled()) return new NextResponse(null, { status: 404 })
  const path = (await isBackInOwnAccount()) ? '/' : '/demo'
  return NextResponse.redirect(new URL(path, getAppUrl()), 303)
}
