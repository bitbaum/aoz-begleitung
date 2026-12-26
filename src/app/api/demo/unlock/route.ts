/**
 * POST /api/demo/unlock — the access code that opens /demo.
 *
 * Form post (works without JavaScript). Right code: an httpOnly cookie for 30
 * days and on to /demo, or to the page that asked for it. Wrong code or too many tries: back to /demo with
 * the reason. Without DEMO_ACCESS_CODE the demo does not exist (404).
 */
import { NextResponse } from 'next/server'
import { joinRoute } from '@/lib/auth/route-boundaries'
import { getAppUrl } from '@/lib/config/app-url'
import { accessCodeMatches, demoEnabled } from '@/lib/simulation/demo-ticket'
import { personaByKey } from '@/lib/simulation/personas'
import { unlockCookie } from '@/lib/simulation/demo-access'
import { allowDemoUnlock } from '@/lib/simulation/demo-limit'

function to(path: string): NextResponse {
  return NextResponse.redirect(new URL(path, getAppUrl()), 303)
}

export async function POST(request: Request) {
  if (!demoEnabled()) return new NextResponse(null, { status: 404 })
  if (!allowDemoUnlock(request)) return to('/demo?error=rate')
  const form = await request.formData().catch(() => null)
  const next = joinRoute(form?.get('next'))
  const role = personaByKey(String(form?.get('rolle') ?? ''))?.key
  if (!accessCodeMatches(form?.get('code'))) {
    return to(`/demo?error=code${next ? `&next=${next}` : ''}${role ? `&rolle=${role}` : ''}`)
  }
  const response = to(next ?? (role ? `/demo?rolle=${role}` : '/demo'))
  response.cookies.set(unlockCookie())
  return response
}
