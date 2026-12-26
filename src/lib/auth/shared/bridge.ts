/**
 * AOZ's sign-in screens, served by the shared runtime.
 *
 * The screens keep their API (POST /api/auth/login, /signup, /claim,
 * /forgot-password, /reset-password and the answers they expect). With
 * AUTH_RUNTIME=accountkit those routes call AccountKit's endpoints in process
 * and translate the answer, so no legacy credential writer runs beside the
 * shared one. Every rate limit, origin check, hash and session is AccountKit's.
 */
import { NextResponse } from 'next/server'
import { CLAIM_ERRORS } from '@bitbaum/accountkit/auth'
import { getAppUrl } from '@/lib/config/app-url'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { DEMO_CREDENTIAL_PREFIX, signTicket } from '@/lib/simulation/demo-ticket'
import type { SessionIdentities } from './identity'
import { identitiesForSession, readSessionScope, rememberOwnSession } from './identity'
import { sharedAuth, CLAIM_PROOF } from './runtime'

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

/** Run one AccountKit endpoint for this request, through its own limiter. */
export async function callShared(
  request: Request,
  route: string,
  body: Record<string, unknown>,
): Promise<SharedAnswer> {
  return readAnswer(await sharedAuth.POST(sharedRequest(request, route, body)))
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

/** Who the session these Set-Cookie headers just opened may act as. */
async function identitiesFromCookies(cookies: string[]): Promise<SessionIdentities> {
  const session = await sessionFromCookies(cookies)
  if (!session) return { staff: null, resident: null }
  return identitiesForSession(session.user.id, await readSessionScope(session.session.id))
}

function respond(json: Record<string, unknown>, status: number, cookies: string[] = []) {
  const response = NextResponse.json(json, { status })
  for (const cookie of cookies) response.headers.append('set-cookie', cookie)
  return response
}

/** The answer the screens expect after any sign-in: where to land, which roles. */
function signedIn(identities: SessionIdentities, cookies: string[]) {
  const roles: Array<'staff' | 'resident'> = []
  if (identities.staff) roles.push('staff')
  if (identities.resident) roles.push('resident')
  return respond(
    { success: true, type: identities.staff ? 'staff' : 'resident', roles },
    200,
    cookies,
  )
}

const NEEDS_VERIFICATION = {
  success: false,
  error: ERROR_MESSAGES.AUTH_EMAIL_NOT_VERIFIED,
  needsVerification: true,
}

export async function sharedEmailLogin(request: Request, email: string, password: string) {
  const answer = await callShared(request, '/sign-in/email', { email, password })
  if (answer.status === 403 && answer.body.code === 'EMAIL_NOT_VERIFIED') {
    return respond(NEEDS_VERIFICATION, 403)
  }
  if (answer.status === 429)
    return respond({ success: false, error: ERROR_MESSAGES.RATE_LIMITED }, 429)
  if (answer.status !== 200) {
    return respond({ success: false, error: ERROR_MESSAGES.INVALID_CREDENTIALS }, 401)
  }
  const identities = await identitiesFromCookies(answer.cookies)
  // Every identity deactivated: the same generic refusal as a wrong password.
  if (!identities.staff && !identities.resident) {
    return respond({ success: false, error: ERROR_MESSAGES.INVALID_CREDENTIALS }, 401)
  }
  return signedIn(identities, answer.cookies)
}

const CLAIM_MESSAGES: Record<string, string> = {
  [CLAIM_ERRORS.invalid]: ERROR_MESSAGES.AUTH_CODE_UNKNOWN,
  [CLAIM_ERRORS.alreadyClaimed]: ERROR_MESSAGES.AUTH_ALREADY_REGISTERED,
  [CLAIM_ERRORS.emailTaken]: ERROR_MESSAGES.AUTH_EMAIL_TAKEN,
  [CLAIM_ERRORS.emailNeedsRecovery]: ERROR_MESSAGES.AUTH_EMAIL_NEEDS_RECOVERY,
  [CLAIM_ERRORS.linkPasswordMismatch]: ERROR_MESSAGES.AUTH_LINK_PASSWORD_MISMATCH,
  [CLAIM_ERRORS.verifiedEmailMismatch]: ERROR_MESSAGES.AUTH_VERIFIED_EMAIL_MISMATCH,
}

/**
 * Claim a personal claim link (codes are retired as a proof, 2026-12). `invalidStatus` keeps each screen's answer for
 * a proof that names nobody (the claim-link page shows "link expired" on 410).
 */
export async function sharedClaim(
  request: Request,
  proof: { link: string },
  input: { email: string; password: string },
  invalidStatus = 400,
  invalidMessage: string = ERROR_MESSAGES.AUTH_CODE_UNKNOWN,
) {
  const credential = CLAIM_PROOF.link(proof.link)
  const answer = await callShared(request, '/provision/claim', {
    credential,
    ...input,
    callbackURL: '/login?verified=1',
  })
  if (answer.status === 429)
    return respond({ success: false, error: ERROR_MESSAGES.RATE_LIMITED }, 429)
  if (
    answer.status === 400 ||
    (answer.status === 403 && answer.body.code === CLAIM_ERRORS.invalid)
  ) {
    // Shape refused (an address that cannot receive mail, an empty password).
    return respond({ success: false, error: ERROR_MESSAGES.AUTH_EMAIL_INVALID }, 400)
  }
  if (answer.status !== 200) {
    const code = String(answer.body.code ?? '')
    if (code === CLAIM_ERRORS.invalid) {
      return respond({ success: false, error: invalidMessage }, invalidStatus)
    }
    return respond(
      { success: false, error: CLAIM_MESSAGES[code] ?? ERROR_MESSAGES.SESSION_ERROR },
      answer.status === 401 ? 401 : 400,
    )
  }
  if (answer.body.status === 'verify_email') {
    return respond({ success: true, verifyEmail: true }, 200)
  }
  if (answer.body.status === 'sign_in') {
    return respond({ success: true, signIn: true }, 200)
  }
  return signedIn(await identitiesFromCookies(answer.cookies), answer.cookies)
}

export async function sharedForgotPassword(request: Request, email: string) {
  const answer = await callShared(request, '/request-password-reset', {
    email,
    redirectTo: `${getAppUrl()}/reset-password`,
  })
  if (answer.status === 429)
    return respond({ success: false, error: ERROR_MESSAGES.RATE_LIMITED }, 429)
  // Without a mail transport AccountKit refuses recovery; say so loudly, as
  // the legacy route did, rather than pretend a link is on its way.
  if (answer.status !== 200) {
    return respond({ success: false, error: ERROR_MESSAGES.AUTH_EMAIL_NOT_CONFIGURED }, 503)
  }
  return respond({ success: true }, 200)
}

export async function sharedResetPassword(request: Request, token: string, password: string) {
  const answer = await callShared(request, '/reset-password', { token, newPassword: password })
  if (answer.status === 429)
    return respond({ success: false, error: ERROR_MESSAGES.RATE_LIMITED }, 429)
  if (answer.status !== 200) {
    return respond({ success: false, error: ERROR_MESSAGES.AUTH_RESET_TOKEN_INVALID }, 400)
  }
  return respond({ success: true }, 200)
}

export async function sharedResendVerification(request: Request, email: string) {
  const answer = await callShared(request, '/send-verification-email', {
    email,
    callbackURL: '/login?verified=1',
  })
  if (answer.status === 429)
    return respond({ success: false, error: ERROR_MESSAGES.RATE_LIMITED }, 429)
  return respond({ success: answer.status === 200 }, answer.status === 200 ? 200 : 400)
}
