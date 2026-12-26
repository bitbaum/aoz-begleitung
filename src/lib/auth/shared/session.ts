/**
 * Who this request is, from a shared session: read once per request, with
 * every authorization fact reloaded from the rows (./identity).
 */
import { cache } from 'react'
import { cookies } from 'next/headers'
import { eq } from 'drizzle-orm'
import { db, user } from '@/lib/db'
import { logger } from '@/lib/logger'
import {
  closeBorrowedSession,
  cookieFor,
  deleteSharedSession,
  type SessionCookie,
} from './borrowed'
import {
  identitiesForSession,
  readSessionScope,
  type SessionIdentities,
  type SessionScope,
} from './identity'
import { sharedAuth, sharedAuthEnabled } from './runtime'

const SIGNED_OUT: SessionIdentities = { staff: null, resident: null }

export const getSharedIdentities = cache(async (): Promise<SessionIdentities> => {
  const session = await sharedAuth.getSession()
  if (!session) return SIGNED_OUT
  return identitiesForSession(session.user.id, await readSessionScope(session.session.id))
})

/** Sessions this process has already recorded, so a page view costs no write. */
const recorded = new Set<string>()

/**
 * «Zuletzt» in the team list: when this person's session was first seen. Read
 * off the session rather than a sign-in route, because a password, a passkey,
 * a mail code and a claim each open one, and only the session is common to all.
 * A borrowed view is not the colleague being here and is never recorded.
 */
export async function recordSignIn(staffId: string, sessionId: string): Promise<void> {
  if (recorded.has(sessionId)) return
  if (recorded.size > 5_000) recorded.clear()
  recorded.add(sessionId)
  await db
    .update(user)
    .set({ lastLoginAt: new Date() })
    .where(eq(user.id, staffId))
    .catch((error) => logger.errorWithCause('Recording a sign-in failed', error, { staffId }))
}

/**
 * The proxy's question: who is this, and is it a borrowed view? The scope is
 * returned even when nobody resolves (a borrowed view whose opener was
 * deactivated), because read-only must hold for exactly that session too.
 */
export async function sharedRequestFor(requestHeaders: Headers): Promise<{
  identities: SessionIdentities
  borrowed: boolean
  /** Signed in as themselves, with nothing to open yet: they just registered. */
  isNewcomer: boolean
}> {
  const session = await sharedAuth.sessionFor(requestHeaders).catch(() => null)
  if (!session) return { identities: SIGNED_OUT, borrowed: false, isNewcomer: false }
  const scope = await readSessionScope(session.session.id)
  const identities = await identitiesForSession(session.user.id, scope)
  const borrowed = scope.impersonatorStaffId !== null
  if (identities.staff && !borrowed) {
    await recordSignIn(identities.staff.id, session.session.id)
  }
  const isNewcomer = isOwnSignIn(scope) && !identities.staff && !identities.resident
  return { identities, borrowed, isNewcomer }
}

/** A full sign-in by the person: not a borrowed view, and not a demo persona's one side. */
function isOwnSignIn(scope: SessionScope): boolean {
  return scope.side === null && scope.impersonatorStaffId === null
}

/** The account that is signed in as itself, whatever it may open; null for anybody else. */
export const getOwnAccount = cache(
  async (): Promise<{ sharedUserId: string; identities: SessionIdentities } | null> => {
    const session = await sharedAuth.getSession()
    if (!session || !isOwnSignIn(await readSessionScope(session.session.id))) return null
    return { sharedUserId: session.user.id, identities: await getSharedIdentities() }
  },
)

/** The raw shared session of this request (id and token), for the routes that end or swap it. */
export const getSharedSession = cache(async () => sharedAuth.getSession())

/** Write a session cookie decided by ./borrowed onto this response. */
export async function writeSessionCookie(cookie: SessionCookie): Promise<void> {
  const store = await cookies()
  store.set(cookie.name, cookie.value, cookie.options)
}

/**
 * The person's own session: this one, or the one behind the view they are in
 * (a colleague's, a demo persona's). Null for a visitor of the demo.
 */
export const getOwnSessionId = cache(async (): Promise<string | null> => {
  const current = await getSharedSession()
  if (!current) return null
  const scope = await readSessionScope(current.session.id)
  return isOwnSignIn(scope) ? current.session.id : (scope.returnSessionId ?? null)
})

/** In somebody else's view, with one's own account to go back to? */
export async function isVisiting(): Promise<boolean> {
  if (!sharedAuthEnabled()) return false
  const own = await getOwnSessionId()
  return own !== null && own !== (await getSharedSession())?.session.id
}

/** Leave a view. True: back in one's own account; false: signed out. */
export async function leaveView(): Promise<boolean> {
  const current = await getSharedSession()
  if (!current) return false
  const back = await closeBorrowedSession(current.session.id)
  await writeSessionCookie(back)
  return back.value !== ''
}

/**
 * Sign out: the shared session is deleted, not just forgotten by this browser,
 * and with it the own session behind a view, or signing out would leave it open.
 */
export async function endSharedSession(): Promise<void> {
  const current = await getSharedSession()
  if (current) {
    const own = await getOwnSessionId()
    await deleteSharedSession(current.session.id)
    if (own && own !== current.session.id) await deleteSharedSession(own)
  }
  await writeSessionCookie(await cookieFor(null))
}
