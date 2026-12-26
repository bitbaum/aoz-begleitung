/**
 * Opens a session as a simulated persona for /demo, through AccountKit's own
 * endpoint and with its cookies.
 */
import { getAppUrl } from '@/lib/config/app-url'
import { DEMO_CREDENTIAL_PREFIX, signTicket } from '@/lib/simulation/demo-ticket'
import { rememberOwnSession } from './identity'
import { sharedAuth } from './runtime'

interface SharedAnswer {
  status: number
  body: Record<string, unknown>
  cookies: string[]
}

function sharedRequest(request: Request, route: string, body: Record<string, unknown>): Request {
  const origin = new URL(getAppUrl()).origin
  const headers = new Headers({ origin, 'content-type': 'application/json' })
  for (const name of ['cookie', 'x-forwarded-for', 'x-real-ip', 'user-agent']) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }
  return new Request(`${origin}/api/auth${route}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
}

async function readAnswer(response: Response): Promise<SharedAnswer> {
  const text = await response.text()
  let parsed: Record<string, unknown> = {}
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}
  } catch {
    // An answer that is not JSON carries nothing to translate.
  }
  return { status: response.status, body: parsed, cookies: response.headers.getSetCookie() }
}

/**
 * Open a session as a simulated persona, WITHOUT AccountKit's guessing limit.
 *
 * That limit (ten credentials per network in 15 minutes) ended a presentation
 * at the tenth switch between team and client, and spent the real sign-ins of
 * everybody in the same office. There is nothing to guess here: the ticket is
 * signed in this function, for a persona key, so no caller can hand in a
 * credential of their own. The route checks the demo unlock and its own limit.
 *
 * `ownSessionId` is the session of whoever is looking: the persona's session
 * remembers it, and leaving the demo returns to it.
 */
export async function signInAsPersona(
  request: Request,
  personaKey: string,
  ownSessionId: string | null = null,
): Promise<SharedAnswer> {
  if (!sharedAuth.authStatus().ready) return { status: 503, body: {}, cookies: [] }
  const credential = `${DEMO_CREDENTIAL_PREFIX}${signTicket(personaKey)}`
  const answer = await readAnswer(
    await sharedAuth.getAuth().handler(sharedRequest(request, '/sign-in/domain', { credential })),
  )
  if (answer.status === 200 && ownSessionId) {
    const opened = await sessionFromCookies(answer.cookies)
    if (opened) await rememberOwnSession(opened.session.id, ownSessionId)
  }
  return answer
}

/** The session these Set-Cookie headers just opened. */
async function sessionFromCookies(cookies: string[]) {
  const cookie = cookies.map((c) => c.split(';')[0]).join('; ')
  return cookie ? sharedAuth.sessionFor(new Headers({ cookie })).catch(() => null) : null
}
