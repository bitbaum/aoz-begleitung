/**
 * The first administrator of a new installation.
 *
 *   ADMIN_NAME="…" ADMIN_EMAIL="…" pnpm run db:seed:admin
 *
 * Prints a personal link, valid 14 days and once, with which that person sets
 * their own password. Everybody else is invited from «Verwaltung → Team».
 * Run it again for the same address to get a fresh link (lost or expired).
 */

import { eq } from 'drizzle-orm'
import { accountIdentity, db, sharedAuthUser, user } from '@/lib/db'
import { BRAND } from '@/lib/config/brand'
import { WIDEST_CAPABILITIES } from '@/lib/auth/role-policy'
import { generateStaffCode } from '@/lib/auth/code-generation'
import { claimPath, issueClaimInvite } from '@/lib/auth/claim-invites'
import { attachInvitedEmail } from '@/lib/auth/shared/identity'
import { getAppUrl } from '@/lib/config/app-url'

async function main() {
  const name = process.env.ADMIN_NAME?.trim()
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  if (!name || !email) {
    throw new Error('ADMIN_NAME and ADMIN_EMAIL are required: the link belongs to one person.')
  }
  const [known] = await db
    .select({ staffId: accountIdentity.staffId })
    .from(sharedAuthUser)
    .innerJoin(accountIdentity, eq(accountIdentity.sharedUserId, sharedAuthUser.id))
    .where(eq(sharedAuthUser.email, email))
  if (known && !known.staffId) throw new Error(`${email} already belongs to a client's account.`)

  let userId = known?.staffId ?? null
  if (!userId) {
    // Reach is SPREAD from the SSOT, never restated: a row that only said
    // `role: 'ADMIN'` once produced an administrator without administration.
    const [created] = await db
      .insert(user)
      .values({ code: generateStaffCode(), name, ...WIDEST_CAPABILITIES, active: true })
      .returning({ id: user.id })
    userId = created.id
    if ((await attachInvitedEmail('staff', userId, email)) !== 'attached') {
      throw new Error(`${email} is already in use.`)
    }
  }
  const invite = await issueClaimInvite(userId, null)
  if (!invite.ok) {
    console.log(`${email} already has a password. Sign in at ${getAppUrl()}/login`)
    return
  }
  console.log(`Administrator: ${name} <${email}>`)
  console.log(`Personal link, valid until ${invite.expiresAt.toISOString().slice(0, 10)}:`)
  console.log(`${getAppUrl()}${claimPath(invite.token)}`)
}

main()
  .then(() => {
    // The pg Pool keeps the event loop alive — exit explicitly on success.
    process.exit(0)
  })
  .catch((e) => {
    console.error('Error creating admin user:', e)
    process.exit(1)
  })
