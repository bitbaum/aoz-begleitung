/**
 * POST /api/demo/sign-in — one tap: become a simulated persona.
 *
 * Needs the /demo unlock cookie. Signs a 60-second ticket for the persona and
 * redeems it through AccountKit's own `/sign-in/domain`, so the result is a
 * NORMAL shared session (cookies, idle limit, sign-out) — scoped to the
 * persona's side, holding exactly its role's permissions. Only simulated rows
 * can be reached this way (`lib/simulation/demo-credential.ts`).
 */
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { getAppUrl } from '@/lib/config/app-url'
import { callShared } from '@/lib/auth/shared/bridge'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { personaByKey } from '@/lib/simulation/personas'
import {
  DEMO_CREDENTIAL_PREFIX,
  DEMO_UNLOCK_COOKIE,
  demoEnabled,
  isUnlocked,
  signTicket,
} from '@/lib/simulation/demo-ticket'
import { allowDemoSignIn } from '@/lib/simulation/demo-limit'

function to(path: string): NextResponse {
  return NextResponse.redirect(new URL(path, getAppUrl()), 303)
}

export async function POST(request: Request) {
  if (!demoEnabled() || !sharedAuthEnabled()) return new NextResponse(null, { status: 404 })
  if (!isUnlocked((await cookies()).get(DEMO_UNLOCK_COOKIE)?.value)) return to('/demo')
  if (!allowDemoSignIn(request)) return to('/demo?error=rate')
  const form = await request.formData().catch(() => null)
  const persona = personaByKey(String(form?.get('persona') ?? ''))
  if (!persona) return to('/demo')

  const answer = await callShared(request, '/sign-in/domain', {
    credential: `${DEMO_CREDENTIAL_PREFIX}${signTicket(persona.key)}`,
  })
  if (answer.status === 429) return to('/demo?error=rate')
  if (answer.status !== 200) return to('/demo?error=persona')

  const response = to(persona.side === 'resident' ? '/portal' : '/')
  for (const cookie of answer.cookies) response.headers.append('set-cookie', cookie)
  return response
}
