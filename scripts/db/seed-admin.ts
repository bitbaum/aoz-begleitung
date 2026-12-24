/**
 * The first administrator of a new installation.
 *
 *   ADMIN_NAME="…" ADMIN_EMAIL="…" pnpm run db:seed:admin
 *
 * Prints a personal link, valid 14 days and once, with which that person sets
 * their own password. Everybody else is invited from «Verwaltung → Team».
 * Run it again for the same address to get a fresh link (lost or expired).
 *
 * On the old sign-in (`AUTH_RUNTIME` not shared; the E2E database) it prints a
 * login code instead. There is no default code: the old default was published
 * in this repository, and the login refuses it (published-codes.ts).
 */

import { eq } from 'drizzle-orm'
import { accountIdentity, account, db, sharedAuthUser, user } from '@/lib/db'
import { BRAND } from '@/lib/config/brand'
import { WIDEST_CAPABILITIES } from '@/lib/auth/role-policy'
import { generateStaffCode } from '@/lib/auth/code-generation'
import { isPublishedCode } from '@/lib/auth/published-codes'
import { claimPath, issueClaimInvite } from '@/lib/auth/claim-invites'
import { attachInvitedEmail } from '@/lib/auth/shared/identity'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { getAppUrl } from '@/lib/config/app-url'

// Random unless given, with the active brand's prefix. Never a fixed default.
const ADMIN_CODE = process.env.ADMIN_CODE?.trim() || generateStaffCode()
const ADMIN_NAME = process.env.ADMIN_NAME || 'Administrator'
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@aoz.ch'

/** A person with every right, whichever way they will sign in. */
function administrator() {
  // Reach is SPREAD from the SSOT, never restated: a row that only said
  // `role: 'ADMIN'` once produced an administrator without administration.
  return { code: ADMIN_CODE, name: ADMIN_NAME, ...WIDEST_CAPABILITIES, active: true }
}

async function firstAdministratorByLink() {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_NAME) {
    throw new Error('ADMIN_NAME and ADMIN_EMAIL are required: the link belongs to one person.')
  }
  const email = ADMIN_EMAIL.toLowerCase()
  const [known] = await db
    .select({ staffId: accountIdentity.staffId })
    .from(sharedAuthUser)
    .innerJoin(accountIdentity, eq(accountIdentity.sharedUserId, sharedAuthUser.id))
    .where(eq(sharedAuthUser.email, email))
  if (known && !known.staffId) throw new Error(`${email} already belongs to a client's account.`)

  let userId = known?.staffId ?? null
  if (!userId) {
    const [created] = await db.insert(user).values(administrator()).returning({ id: user.id })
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
  console.log(`Administrator: ${ADMIN_NAME} <${email}>`)
  console.log(`Personal link, valid until ${invite.expiresAt.toISOString().slice(0, 10)}:`)
  console.log(`${getAppUrl()}${claimPath(invite.token)}`)
}

async function main() {
  if (sharedAuthEnabled()) return firstAdministratorByLink()

  if (isPublishedCode(ADMIN_CODE)) {
    throw new Error(
      'ADMIN_CODE is a code that was published in this repository; the login refuses it. ' +
        'Unset ADMIN_CODE to have a random one generated.',
    )
  }

  console.log('Creating admin user...')

  // Check if admin already exists by code
  const existingByCode = await db.query.user.findFirst({
    where: eq(user.code, ADMIN_CODE),
  })

  if (existingByCode) {
    console.log(`Admin user already exists with code: ${ADMIN_CODE}`)
    return
  }

  // Email lives on the Account, not the User — an admin seeded under a former
  // code prefix is found through the account that carries the same email.
  const existingByEmail = ADMIN_EMAIL
    ? await db.query.account.findFirst({
        where: eq(account.email, ADMIN_EMAIL.toLowerCase()),
        columns: { userId: true },
      })
    : null

  if (existingByEmail?.userId) {
    // Update existing user to have a code
    await db.update(user).set({ code: ADMIN_CODE }).where(eq(user.id, existingByEmail.userId))
    console.log(`Updated existing admin with code: ${ADMIN_CODE}`)
    return
  }

  // No password: the account is unclaimed until its owner sets one.
  const admin = await db.transaction(async (tx) => {
    const [created] = await tx.insert(user).values(administrator()).returning()
    await tx.insert(account).values({ email: ADMIN_EMAIL.toLowerCase(), userId: created.id })
    return created
  })

  console.log('Admin user created successfully!')
  console.log(`  Code: ${admin.code}`)
  console.log(`  Name: ${admin.name}`)
  console.log(`  Role: ${admin.role}`)
  console.log('')
  console.log(`Use code "${admin.code}" to log in.`)
  console.log('')
  console.log(`To generate additional staff codes, use: ${generateStaffCode()}`)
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
