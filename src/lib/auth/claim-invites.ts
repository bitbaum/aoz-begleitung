/**
 * Claim links: how a real colleague takes over the staff account that was
 * provisioned for them — and, since login codes were retired (2026-12), how a
 * real client takes over the resident profile staff created for them
 * (`ResidentClaimInvite`, same hashing, expiry and single-use rules). It is the
 * only way a real person is attached to an existing profile.
 *
 * An administrator issues a link for ONE person. It is single-use, expires
 * after CLAIM_INVITE_TTL_MS, and only its SHA-256 hash is stored. Opening it
 * lets that person set their own email + password, after which they sign in
 * like everyone else.
 *
 * This replaced the public one-click quick-access buttons on /login, which
 * signed anyone holding the URL into real, named staff accounts.
 */

import { createHash, randomBytes } from 'crypto'
import { and, eq, exists, gt, inArray, isNotNull, isNull, not, or, sql } from 'drizzle-orm'
import {
  db,
  claimInvite,
  residentClaimInvite,
  resident,
  user,
  accountIdentity,
  sharedAuthAccount,
  sharedAuthSession,
  sharedAuthUser,
} from '@/lib/db'

export const CLAIM_INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000
/** A client's may come on paper, handed over at the next visit. */
export const CLIENT_INVITE_TTL_MS = 30 * 24 * 60 * 60 * 1000

/** Whose profile a link hands over. */
export type ClaimSide = 'staff' | 'resident'

export function hashClaimToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}

/** The public path a claim link opens. */
export function claimPath(raw: string): string {
  return `/claim?token=${encodeURIComponent(raw)}`
}

export type IssueResult =
  | { ok: true; token: string; expiresAt: Date }
  | { ok: false; reason: 'not_found' | 'already_claimed' }

/**
 * Issue a fresh link for a staff member, revoking every earlier unused one —
 * only the newest link works.
 */
export async function issueClaimInvite(
  userId: string,
  createdById: string | null,
  now: Date = new Date(),
): Promise<IssueResult> {
  const target = await db.query.user.findFirst({
    where: and(eq(user.id, userId), eq(user.active, true)),
    columns: { id: true },
  })
  if (!target) return { ok: false, reason: 'not_found' }

  // Already has a password: they sign in normally / reset via email.
  if (await hasPassword('staff', userId)) return { ok: false, reason: 'already_claimed' }

  await revokeClaimInvites(userId, now)

  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(now.getTime() + CLAIM_INVITE_TTL_MS)
  await db.insert(claimInvite).values({
    userId,
    createdById,
    tokenHash: hashClaimToken(token),
    expiresAt,
  })
  return { ok: true, token, expiresAt }
}

export interface AccessState {
  /** The address they sign in with, never a reserved placeholder. */
  email: string | null
  /** They took their profile over: a password, another provider or a confirmed address. */
  claimed: boolean
}

const NO_ACCESS: AccessState = { email: null, claimed: false }

/** Who of these people can sign in. */
export async function accessStates(
  side: ClaimSide,
  actorIds: readonly string[],
): Promise<(actorId: string) => AccessState> {
  const states = new Map<string, AccessState>()
  const ids = [...actorIds]
  if (ids.length > 0) {
    const actor = side === 'staff' ? accountIdentity.staffId : accountIdentity.residentId
    const rows = await db
      .select({
        actorId: actor,
        email: sharedAuthUser.email,
        verified: sharedAuthUser.emailVerified,
        way: sharedAuthAccount.id,
      })
      .from(accountIdentity)
      .innerJoin(sharedAuthUser, eq(sharedAuthUser.id, accountIdentity.sharedUserId))
      .leftJoin(sharedAuthAccount, eq(sharedAuthAccount.userId, sharedAuthUser.id))
      .where(inArray(actor, ids))
    for (const row of rows) {
      states.set(row.actorId!, {
        email: row.email.endsWith('.invalid') ? null : row.email,
        claimed: row.way !== null || row.verified,
      })
    }
  }
  return (actorId) => states.get(actorId) ?? NO_ACCESS
}

/** In SQL: a client who cannot open their portal yet, with an account or on a phone. */
export function withoutAccess() {
  const signIn = (condition: ReturnType<typeof or>) =>
    exists(
      db
        .select({ one: sql`1` })
        .from(accountIdentity)
        .innerJoin(sharedAuthUser, eq(sharedAuthUser.id, accountIdentity.sharedUserId))
        .leftJoin(sharedAuthAccount, eq(sharedAuthAccount.userId, sharedAuthUser.id))
        .leftJoin(
          sharedAuthSession,
          and(
            eq(sharedAuthSession.userId, sharedAuthUser.id),
            gt(sharedAuthSession.expiresAt, sql`now()`),
          ),
        )
        .where(and(eq(accountIdentity.residentId, resident.id), condition)),
    )
  return not(
    signIn(
      or(
        eq(sharedAuthUser.emailVerified, true),
        isNotNull(sharedAuthAccount.id),
        isNotNull(sharedAuthSession.id),
      ),
    ),
  )
}

/** Opened with the personal code alone: no address, but a phone that is signed in. */
export async function isOnPhoneOnly(residentId: string): Promise<boolean> {
  if ((await accessStates('resident', [residentId]))(residentId).claimed) return false
  const [open] = await db
    .select({ id: sharedAuthSession.id })
    .from(sharedAuthSession)
    .innerJoin(accountIdentity, eq(accountIdentity.sharedUserId, sharedAuthSession.userId))
    .where(
      and(eq(accountIdentity.residentId, residentId), gt(sharedAuthSession.expiresAt, new Date())),
    )
    .limit(1)
  return open !== undefined
}

/** Whether this identity already has a way to sign in. */
async function hasPassword(side: ClaimSide, actorId: string): Promise<boolean> {
  return (await accessStates(side, [actorId]))(actorId).claimed
}

/** Revoke every still-open link for a person. */
export async function revokeClaimInvites(userId: string, now: Date = new Date()): Promise<void> {
  await db
    .update(claimInvite)
    .set({ revokedAt: now })
    .where(
      and(
        eq(claimInvite.userId, userId),
        isNull(claimInvite.usedAt),
        isNull(claimInvite.revokedAt),
      ),
    )
}

function openWhere(raw: string, now: Date) {
  return and(
    eq(claimInvite.tokenHash, hashClaimToken(raw)),
    isNull(claimInvite.usedAt),
    isNull(claimInvite.revokedAt),
    gt(claimInvite.expiresAt, now),
  )
}

function openResidentWhere(raw: string, now: Date) {
  return and(
    eq(residentClaimInvite.tokenHash, hashClaimToken(raw)),
    isNull(residentClaimInvite.usedAt),
    isNull(residentClaimInvite.revokedAt),
    gt(residentClaimInvite.expiresAt, now),
  )
}

/**
 * Issue a fresh link for a client's profile, revoking every earlier unused
 * one. Staff with `residents:write` issue it from the resident page. A
 * simulated profile has nobody to hand it to and is refused like an unknown one.
 */
export async function issueResidentClaimInvite(
  residentId: string,
  createdById: string | null,
  now: Date = new Date(),
): Promise<IssueResult> {
  const target = await db.query.resident.findFirst({
    where: and(eq(resident.id, residentId), eq(resident.isSimulated, false)),
    columns: { id: true },
  })
  if (!target) return { ok: false, reason: 'not_found' }
  if (await hasPassword('resident', residentId)) return { ok: false, reason: 'already_claimed' }

  await revokeResidentClaimInvites(residentId, now)

  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(now.getTime() + CLIENT_INVITE_TTL_MS)
  await db.insert(residentClaimInvite).values({
    residentId,
    createdById,
    tokenHash: hashClaimToken(token),
    expiresAt,
  })
  return { ok: true, token, expiresAt }
}

export async function revokeResidentClaimInvites(
  residentId: string,
  now: Date = new Date(),
): Promise<void> {
  await db
    .update(residentClaimInvite)
    .set({ revokedAt: now })
    .where(
      and(
        eq(residentClaimInvite.residentId, residentId),
        isNull(residentClaimInvite.usedAt),
        isNull(residentClaimInvite.revokedAt),
      ),
    )
}

/**
 * Who a link is for, without using it up — so the page can greet the person.
 * Null for unknown, used, revoked or expired links (one generic answer).
 * Staff links first, then client links: a token is 32 random bytes, so it
 * names at most one row in either table.
 */
export async function peekClaimInvite(
  raw: string,
  now: Date = new Date(),
): Promise<{ side: ClaimSide; name: string; email: string | null } | null> {
  if (!raw) return null
  const row = await db.query.claimInvite.findFirst({
    where: openWhere(raw, now),
    columns: { id: true, userId: true },
    with: { user: { columns: { name: true, active: true } } },
  })
  if (row) {
    return row.user?.active
      ? { side: 'staff', name: row.user.name, email: await invitedEmail('staff', row.userId) }
      : null
  }
  const client = await db.query.residentClaimInvite.findFirst({
    where: openResidentWhere(raw, now),
    columns: { id: true, residentId: true },
    with: { resident: { columns: { displayName: true, isSimulated: true } } },
  })
  if (!client?.resident || client.resident.isSimulated) return null
  return {
    side: 'resident',
    name: client.resident.displayName ?? '',
    email: await invitedEmail('resident', client.residentId),
  }
}

/**
 * The address the invitation was sent to, if the identity already holds one —
 * so the claim form can fill it in instead of asking the person to type the
 * address their own invitation arrived at. Never a synthetic `.invalid`
 * placeholder. Only ever shown to the holder of the link, who received it there.
 */
async function invitedEmail(side: ClaimSide, id: string): Promise<string | null> {
  return (await accessStates(side, [id]))(id).email
}

/** A taken link: which identity it hands over, and how to give it back. */
export interface TakenClaim {
  id: string
  side: ClaimSide
  actorId: string
}

/**
 * Atomically take the link: marks it used and returns the identity behind it,
 * or null. If the account step afterwards fails, call `releaseClaimInvite` so
 * the person can try again with the same link.
 */
export async function takeClaimInvite(
  raw: string,
  now: Date = new Date(),
): Promise<TakenClaim | null> {
  if (!raw) return null
  const [taken] = await db
    .update(claimInvite)
    .set({ usedAt: now })
    .where(openWhere(raw, now))
    .returning({ id: claimInvite.id, userId: claimInvite.userId })
  if (taken) {
    const staff = await db.query.user.findFirst({
      where: and(eq(user.id, taken.userId), eq(user.active, true)),
      columns: { id: true },
    })
    if (!staff) return null
    return { id: taken.id, side: 'staff', actorId: staff.id }
  }
  const [client] = await db
    .update(residentClaimInvite)
    .set({ usedAt: now })
    .where(openResidentWhere(raw, now))
    .returning({ id: residentClaimInvite.id, residentId: residentClaimInvite.residentId })
  if (!client) return null
  const row = await db.query.resident.findFirst({
    where: and(eq(resident.id, client.residentId), eq(resident.isSimulated, false)),
    columns: { id: true },
  })
  if (!row) return null
  return { id: client.id, side: 'resident', actorId: row.id }
}

export async function releaseClaimInvite(taken: Pick<TakenClaim, 'id' | 'side'>): Promise<void> {
  if (taken.side === 'resident') {
    await db
      .update(residentClaimInvite)
      .set({ usedAt: null })
      .where(eq(residentClaimInvite.id, taken.id))
    return
  }
  await db.update(claimInvite).set({ usedAt: null }).where(eq(claimInvite.id, taken.id))
}
