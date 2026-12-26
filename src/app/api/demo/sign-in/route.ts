/**
 * POST /api/demo/sign-in — one tap: become a simulated persona.
 *
 * Needs `mayOpenDemo` (the access code, or a colleague of the back office). `signInAsPersona` redeems a 60-second ticket
 * through AccountKit's own `/sign-in/domain`, so the result is a
 * NORMAL shared session (cookies, idle limit, sign-out) — scoped to the
 * persona's side, holding exactly its role's permissions. The presenter bar
 * posts `side` (the other half of the story) and `from` (the page it was on),
 * and lands on the counterpart page; a walkthrough posts `to`, one of its own pages. Only simulated rows
 * can be reached this way (`lib/simulation/demo-credential.ts`).
 */
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { getAppUrl } from '@/lib/config/app-url'
import { signInAsPersona } from '@/lib/auth/shared/persona-session'
import { getOwnSessionId } from '@/lib/auth/shared/session'
import { guidePath } from '@/lib/simulation/guides'
import { personaByKey } from '@/lib/simulation/personas'
import { PRESENTER_COOKIE, personaForSide, presenterLanding } from '@/lib/simulation/presenter'
import { mayOpenDemo, unlockCookie } from '@/lib/simulation/demo-access'
import { demoEnabled } from '@/lib/simulation/demo-ticket'
import { ensureDemoBoard } from '@/lib/simulation/demo-board'
import { allowDemoSignIn } from '@/lib/simulation/demo-limit'

function to(path: string): NextResponse {
  return NextResponse.redirect(new URL(path, getAppUrl()), 303)
}

export async function POST(request: Request) {
  if (!demoEnabled()) return new NextResponse(null, { status: 404 })
  const jar = await cookies()
  if (!(await mayOpenDemo())) return to('/demo')
  if (!allowDemoSignIn(request)) return to('/demo?error=rate')
  const form = await request.formData().catch(() => null)
  const side = form?.get('side')
  const persona =
    side === 'staff' || side === 'resident'
      ? personaForSide(side, jar.get(PRESENTER_COOKIE)?.value)
      : personaByKey(String(form?.get('persona') ?? ''))
  if (!persona) return to('/demo')

  await ensureDemoBoard()
  const answer = await signInAsPersona(request, persona.key, await getOwnSessionId())
  if (answer.status !== 200) return to('/demo?error=persona')

  const response = to(
    guidePath(persona.key, form?.get('to')) ??
      presenterLanding(persona, String(form?.get('from') ?? '')),
  )
  // The persona takes the place of the person's own session, which it remembers
  // (sign-out returns to it); the demo stays open.
  response.cookies.set(unlockCookie())
  if (persona.side === 'staff') {
    response.cookies.set(PRESENTER_COOKIE, persona.key, {
      httpOnly: true,
      sameSite: 'lax',
      secure: getAppUrl().startsWith('https'),
      path: '/api/demo',
    })
  }
  // Last: `response.cookies.set` rewrites the header and would drop these.
  for (const cookie of answer.cookies) response.headers.append('set-cookie', cookie)
  return response
}
