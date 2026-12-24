/**
 * Who this request is, from a shared session: read once per request, with
 * every authorization fact reloaded from the rows (./identity).
 */
import { cache } from 'react'
import { cookies } from 'next/headers'
import { and, eq, isNull, lt, or } from 'drizzle-orm'
import { db, user } from '@/lib/db'
import { logger } from '@/lib/logger'
import { cookieFor, deleteSharedSession, type SessionCookie } from './borrowed'
import { identitiesForSession, readSessionScope, type SessionIdentities } from './identity'
import { sharedAuth } from './runtime'

const SIGNED_OUT: SessionIdentities = { staff: null, resident: null }

export const getSharedIdentities = cache(async (): Promise<SessionIdentities> => {
  const session = await sharedAuth.getSession()
  if (!session) return SIGNED_OUT
  return identitiesForSession(session.user.id, await readSessionScope(session.session.id))
})

/** Sessions this process has already recorded, so a page view costs no write. */
const recorded = new Set<string>()

/**
 * «Zuletzt angemeldet» in the team list. Taken from the session rather than
 * from a sign-in route, because a password, a passkey, a mail code and a claim
 * each open one and only the session is common to all. A borrowed view is not
 * the colleague signing in and is never recorded.
 */
export async function recordSignIn(
  staffId: string,
  session: { id: string; createdAt: Date | string },
): Promise<void> {
  if (recorded.has(session.id)) return
  if (recorded.size > 5_000) recorded.clear()
  recorded.add(session.id)
  const at = new Date(session.createdAt)
  await db
    .update(user)
    .set({ lastLoginAt: at })
    .where(and(eq(user.id, staffId), or(isNull(user.lastLoginAt), lt(user.lastLoginAt, at))))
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
}> {
  const session = await sharedAuth.sessionFor(requestHeaders).catch(() => null)
  if (!session) return { identities: SIGNED_OUT, borrowed: false }
  const scope = await readSessionScope(session.session.id)
  const identities = await identitiesForSession(session.user.id, scope)
  const borrowed = scope.impersonatorStaffId !== null
  if (identities.staff && !borrowed) {
    await recordSignIn(identities.staff.id, session.session)
  }
  return { identities, borrowed }
}

/** The raw shared session of this request (id and token), for the routes that end or swap it. */
export const getSharedSession = cache(async () => sharedAuth.getSession())

/** Write a session cookie decided by ./borrowed onto this response. */
export async function writeSessionCookie(cookie: SessionCookie): Promise<void> {
  const store = await cookies()
  store.set(cookie.name, cookie.value, cookie.options)
}

/** Sign out: the shared session is deleted, not just forgotten by this browser. */
export async function endSharedSession(): Promise<void> {
  const current = await getSharedSession()
  if (current) {
    await deleteSharedSession(current.session.id)
  }
  await writeSessionCookie(await cookieFor(null))
}
