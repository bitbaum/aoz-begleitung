/**
 * Opens an administrator's account on the server, for somebody who holds the
 * raw link token on their own machine. Only its SHA-256 hash comes here.
 *
 * The Actions log is public: no name, address, code or token is printed. The
 * person chooses their e-mail address and password when they open the link,
 * and their name afterwards under «Konto».
 *
 * Run again with a new hash for a fresh link: an account nobody has taken over
 * yet is used again instead of leaving a second one behind.
 *
 * env: DATABASE_URL, AUTH_RUNTIME, TOKEN_HASH
 */
import { and, asc, eq } from 'drizzle-orm'
import { accessStates, CLAIM_INVITE_TTL_MS, revokeClaimInvites } from '@/lib/auth/claim-invites'
import { generateStaffCode } from '@/lib/auth/code-generation'
import { WIDEST_CAPABILITIES } from '@/lib/auth/role-policy'
import { claimInvite, db, user } from '@/lib/db'

const OPENED_HERE = 'Administration'

async function main() {
  const tokenHash = (process.env.TOKEN_HASH ?? '').trim()
  if (!/^[0-9a-f]{64}$/.test(tokenHash)) throw new Error('TOKEN_HASH must be 64 hex characters')

  const opened = await db.query.user.findMany({
    where: and(
      eq(user.name, OPENED_HERE),
      eq(user.isSystemAdmin, true),
      eq(user.isSimulated, false),
      eq(user.active, true),
    ),
    columns: { id: true },
    orderBy: [asc(user.createdAt)],
  })
  const access = await accessStates(
    'staff',
    opened.map((row) => row.id),
  )
  let userId = opened.find((row) => !access(row.id).claimed)?.id
  if (!userId) {
    const [created] = await db
      .insert(user)
      .values({
        code: generateStaffCode(),
        name: OPENED_HERE,
        ...WIDEST_CAPABILITIES,
        isSimulated: false,
        active: true,
      })
      .returning({ id: user.id })
    userId = created.id
  }
  await revokeClaimInvites(userId)
  await db.insert(claimInvite).values({
    userId,
    createdById: null,
    tokenHash,
    expiresAt: new Date(Date.now() + CLAIM_INVITE_TTL_MS),
  })
  console.log(`Link stored for account ${userId}, valid 14 days.`)
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(`::error::${error instanceof Error ? error.message : error}`)
    process.exit(1)
  },
)
