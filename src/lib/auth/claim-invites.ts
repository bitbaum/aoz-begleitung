/**
 * Claim links: how a real colleague takes over the staff account that was
 * provisioned for them — and, since login codes were retired (2026-12), how a
 * real client takes over the resident profile staff created for them
 * (`ResidentClaimInvite`, same hashing, expiry and single-use rules). It is the
 * only way a real person is attached to an existing profile.
 *
 * An administrator issues a link for ONE person. It is single-use, expires
 * after CLAIM_INVITE_TTL_MS, and only its SHA-256 hash is stored. Opening it
 * lets that person set their own email + password (the normal account flow,
 * `registerAccount`), after which they sign in like everyone else.
 *
 * This replaced the public one-click quick-access buttons on /login, which
 * signed anyone holding the URL into real, named staff accounts.
 */

import { createHash, randomBytes } from 'crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
import {
  db,
  claimInvite,
  residentClaimInvite,
  resident,
  user,
  account,
  accountIdentity,
  sharedAuthAccount,
  sharedAuthUser,
} from '@/lib/db'
import { sharedAuthEnabled } from './shared/runtime'

export const CLAIM_INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000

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

/** Whether this identity already has a password, in whichever store owns them. */
async function hasPassword(side: ClaimSide, actorId: string): Promise<boolean> {
  if (sharedAuthEnabled()) {
    const mapped = await db.query.accountIdentity.findFirst({
      where: eq(side === 'staff' ? accountIdentity.staffId : accountIdentity.residentId, actorId),
      columns: { sharedUserId: true },
    })
    if (!mapped) return false
    const credential = await db.query.sharedAuthAccount.findFirst({
      where: and(
        eq(sharedAuthAccount.userId, mapped.sharedUserId),
        eq(sharedAuthAccount.providerId, 'credential'),
      ),
      columns: { id: true },
    })
    return credential !== undefined
  }
  const existing = await db.query.account.findFirst({
    where: eq(side === 'staff' ? account.userId : account.residentId, actorId),
    columns: { passwordHash: true },
  })
  return Boolean(existing?.passwordHash)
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
  const expiresAt = new Date(now.getTime() + CLAIM_INVITE_TTL_MS)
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
): Promise<{ name: string; email: string | null } | null> {
  if (!raw) return null
  const row = await db.query.claimInvite.findFirst({
    where: openWhere(raw, now),
    columns: { id: true, userId: true },
    with: { user: { columns: { name: true, active: true } } },
  })
  if (row) {
    return row.user?.active
      ? { name: row.user.name, email: await invitedEmail('staff', row.userId) }
      : null
  }
  const client = await db.query.residentClaimInvite.findFirst({
    where: openResidentWhere(raw, now),
    columns: { id: true, residentId: true },
    with: { resident: { columns: { displayName: true, isSimulated: true } } },
  })
  if (!client?.resident || client.resident.isSimulated) return null
  return {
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
  if (sharedAuthEnabled()) {
    const mapped = await db.query.accountIdentity.findFirst({
      where: eq(side === 'staff' ? accountIdentity.staffId : accountIdentity.residentId, id),
      columns: { sharedUserId: true },
    })
    if (!mapped) return null
    const shared = await db.query.sharedAuthUser.findFirst({
      where: eq(sharedAuthUser.id, mapped.sharedUserId),
      columns: { email: true },
    })
    return shared && !shared.email.endsWith('.invalid') ? shared.email : null
  }
  const legacy = await db.query.account.findFirst({
    where: eq(side === 'staff' ? account.userId : account.residentId, id),
    columns: { email: true },
  })
  return legacy?.email ?? null
}

/** A taken link: which identity it hands over, and how to give it back. */
export interface TakenClaim {
  id: string
  side: ClaimSide
  actorId: string
  /** The identity's record code (legacy runtime's `registerAccount` keys on it). */
  code: string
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
      columns: { id: true, code: true },
    })
    if (!staff) return null
    return { id: taken.id, side: 'staff', actorId: staff.id, code: staff.code }
  }
  const [client] = await db
    .update(residentClaimInvite)
    .set({ usedAt: now })
    .where(openResidentWhere(raw, now))
    .returning({ id: residentClaimInvite.id, residentId: residentClaimInvite.residentId })
  if (!client) return null
  const row = await db.query.resident.findFirst({
    where: and(eq(resident.id, client.residentId), eq(resident.isSimulated, false)),
    columns: { id: true, code: true },
  })
  if (!row) return null
  return { id: client.id, side: 'resident', actorId: row.id, code: row.code }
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
