/**
 * POST /api/demo/unlock — the access code that opens /demo.
 *
 * Form post (works without JavaScript). Right code: an httpOnly cookie for 12
 * hours and back to /demo. Wrong code or too many tries: back to /demo with
 * the reason. Without DEMO_ACCESS_CODE the demo does not exist (404).
 */
import { NextResponse } from 'next/server'
import { getAppUrl } from '@/lib/config/app-url'
import {
  accessCodeMatches,
  demoEnabled,
  DEMO_UNLOCK_COOKIE,
  DEMO_UNLOCK_TTL_MS,
  signUnlock,
} from '@/lib/simulation/demo-ticket'
import { allowDemoUnlock } from '@/lib/simulation/demo-limit'

function back(query = ''): NextResponse {
  return NextResponse.redirect(new URL(`/demo${query}`, getAppUrl()), 303)
}

export async function POST(request: Request) {
  if (!demoEnabled()) return new NextResponse(null, { status: 404 })
  if (!allowDemoUnlock(request)) return back('?error=rate')
  const form = await request.formData().catch(() => null)
  if (!accessCodeMatches(form?.get('code'))) return back('?error=code')
  const response = back()
  response.cookies.set(DEMO_UNLOCK_COOKIE, signUnlock(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(DEMO_UNLOCK_TTL_MS / 1000),
  })
  return response
}
