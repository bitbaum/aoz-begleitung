/**
 * AOZ on AccountKit: the shared credential lifecycle, wired to AOZ's
 * identities. Off until AUTH_RUNTIME=accountkit; the legacy handlers stay
 * authoritative until the final import and switch (docs/ACCOUNTKIT-MIGRATION.md).
 *
 * - Login codes are RETIRED as a way in (owner decision 2026-12): they remain
 *   internal record identifiers. The only domain credential left is a /demo
 *   ticket, which opens a session as one SIMULATED persona
 *   (`lib/simulation/demo-credential.ts`).
 * - A claim link (staff or client) gives its identity a first password through
 *   AccountKit's claim, and joins a second identity only on the existing
 *   account's own password.
 * - Imported bcrypt hashes keep working under their original ids.
 * - "Weiter mit OrangeCat" and Lightning are not offered here (`aozAuthEnv`).
 */
import bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { createAuthRuntime } from '@bitbaum/accountkit/auth/next'
import { createAuthMailer } from '@bitbaum/accountkit/auth/mail'
import type { AccountProvisioning } from '@bitbaum/accountkit/auth/server'
import { BRAND } from '@/lib/config/brand'
import { getAppUrl } from '@/lib/config/app-url'
import { db, resident } from '@/lib/db'
import { releaseClaimInvite, takeClaimInvite } from '../claim-invites'
import { SESSION_DURATION_SECONDS } from '../constants'
import { renderAuthMail } from '@/lib/email/auth-mail'
import { demoDomainCredentials } from '@/lib/simulation/demo-credential'
import { ensureSharedUser, linkIdentity, sharedUserHoldsStaff } from './identity'

/** Whether the shared runtime answers. The legacy handlers answer otherwise. */
export function sharedAuthEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AUTH_RUNTIME === 'accountkit'
}

/**
 * The one proof a claim may carry: a personal claim link (a colleague's or a
 * client's, `lib/auth/claim-invites.ts`). A login code no longer claims
 * anything.
 */
export const CLAIM_PROOF = {
  link: (token: string) => `link:${token}`,
} as const

/**
 * Sign-in methods AOZ does not offer, whatever the box's env holds (owner
 * decision 2026-12: no OrangeCat login here, no Lightning wallet). The fleet
 * env names are shared by every app on the box, so they are hidden from THIS
 * runtime rather than unset: the button disappears (`aozMethods`) and the
 * server mounts no provider for them either.
 */
export const RETIRED_AUTH_ENV = [
  'ORANGECAT_OAUTH_CLIENT_ID',
  'ORANGECAT_OAUTH_CLIENT_SECRET',
  'ORANGECAT_OAUTH_ISSUER',
  'ACCOUNTKIT_LIGHTNING',
] as const

/** `env` with the retired methods' variables hidden. Read live, never copied. */
export function aozAuthEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const hidden = new Set<string>(RETIRED_AUTH_ENV)
  return new Proxy(env, {
    get: (target, prop) =>
      typeof prop === 'string' && hidden.has(prop) ? undefined : Reflect.get(target, prop),
    has: (target, prop) =>
      typeof prop === 'string' && hidden.has(prop) ? false : Reflect.has(target, prop),
    ownKeys: (target) => Reflect.ownKeys(target).filter((key) => !hidden.has(String(key))),
    getOwnPropertyDescriptor: (target, prop) =>
      typeof prop === 'string' && hidden.has(prop)
        ? undefined
        : Reflect.getOwnPropertyDescriptor(target, prop),
  })
}

const site = () => ({
  url: getAppUrl(),
  title: BRAND.productName,
  slug: 'aoz',
})

/** A claimed resident profile is a person's, not a seed's. */
async function clearPlaceholder(side: string, actorId: string): Promise<void> {
  if (side !== 'resident') return
  await db.update(resident).set({ isPlaceholder: false }).where(eq(resident.id, actorId))
}

export const provisioning: AccountProvisioning = {
  async resolve(credential) {
    const split = credential.indexOf(':')
    const kind = credential.slice(0, split)
    const value = credential.slice(split + 1)
    // Only a claim link. A `code:` proof (the retired /register door) names nobody.
    if (split < 1 || !value || kind !== 'link') return null

    // Taken now, so two claims of one link cannot both succeed.
    const taken = await takeClaimInvite(value)
    if (!taken) return null
    const release = () => releaseClaimInvite(taken)
    const sharedUserId = await ensureSharedUser(taken.side, taken.actorId).catch(async (error) => {
      await release()
      throw error
    })
    return {
      userId: sharedUserId,
      link: (target) => linkIdentity(taken.side, taken.actorId, target),
      complete: () => clearPlaceholder(taken.side, taken.actorId),
      release,
    }
  },
}

/** The only domain credential: a /demo ticket for a simulated persona. */
export const domainCredentials = demoDomainCredentials

/**
 * Account mail through the fleet transport (RESEND_*), the one AOZ already
 * sends with. Rendered by AOZ in German: AccountKit's own body is English
 * (`lib/email/auth-mail.ts` says why). `codes: true` because the German
 * sign-in mail prints the code.
 */
export const sharedAuthMailer = createAuthMailer({
  site: site(),
  render: renderAuthMail,
  codes: true,
})

export const sharedAuth = createAuthRuntime({
  site: site(),
  env: aozAuthEnv(),
  mail: sharedAuthMailer,
  isDatabaseConfigured: (env) => sharedAuthEnabled(env) && Boolean(env.DATABASE_URL),
  getDatabase: () => db,
  legacyBcrypt: bcrypt,
  domainCredentials,
  provisioning,
  // Staff sessions keep AOZ's 8-hour idle limit (SESSION_DURATION); anyone
  // holding a staff identity gets it, on every session of that account.
  sessionLifetime: async (userId) =>
    (await sharedUserHoldsStaff(userId)) ? SESSION_DURATION_SECONDS : null,
  // A person never deletes their own login: residents' files, staff duties and
  // the audit trail hang off identities AOZ provisions and retires (an admin
  // deactivates a staff identity; intake closes a resident's). The account
  // panel says whom to ask instead.
  accountDeletion: false,
  // With mail, an unconfirmed address is refused at sign-in with a "send the
  // link again" action, as AOZ's own sign-in always did (AGENTS.md, "Flows").
  emailConfirmation: 'before-sign-in',
})
