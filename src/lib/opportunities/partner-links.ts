/**
 * Partner links (strategy §3.8, B5): one link per organisation, no account.
 *
 * The organisation posts a place through it (the same fields a coach fills,
 * AI fill allowed), the listing waits as a DRAFT for staff approval, and the
 * partner page shows its listings, whether each is live, and how many people
 * are interested — a COUNT, never a name.
 *
 * Same token discipline as `ClaimInvite`: 32 random bytes, only the SHA-256
 * hash stored, revocable. Unlike a claim link it does not expire on its own
 * (a partner posts a few times a year); staff revoke it.
 */

import { randomBytes } from 'crypto'
import { and, eq, isNull } from 'drizzle-orm'
import { db, partnerLink } from '@/lib/db'
import { hashClaimToken } from '@/lib/auth/claim-invites'

/** SHA-256, hex — the same function claim links use. */
export const hashPartnerToken = hashClaimToken

export function partnerPath(rawToken: string): string {
  return `/partner/${encodeURIComponent(rawToken)}`
}

/** A token as it can appear in a URL; anything else is not worth a query. */
export function looksLikePartnerToken(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{32,64}$/.test(raw)
}

export async function issuePartnerLink(
  organisation: string,
  createdById: string | null,
): Promise<{ id: string; token: string }> {
  const token = randomBytes(32).toString('base64url')
  const [row] = await db
    .insert(partnerLink)
    .values({ organisation, createdById, tokenHash: hashPartnerToken(token) })
    .returning({ id: partnerLink.id })
  return { id: row.id, token }
}

/** The live link behind a raw token, or null — revoked and unknown look alike. */
export async function resolvePartnerLink(raw: unknown) {
  if (!looksLikePartnerToken(raw)) return null
  const row = await db.query.partnerLink.findFirst({
    where: and(eq(partnerLink.tokenHash, hashPartnerToken(raw)), isNull(partnerLink.revokedAt)),
    columns: { id: true, organisation: true },
  })
  return row ?? null
}
