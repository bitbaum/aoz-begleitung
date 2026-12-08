/**
 * Inspector accounts — external contractors, provisioned by the people who
 * run the buildings (`inspections:manage`), not through the team invite form
 * (`users:manage`, system administration only).
 *
 * The account is a staff row with role INSPEKTION, scope OWN_DOMAIN and no
 * system flag; role-policy.ts makes those three facts irrelevant anyway (a
 * contractor holds exactly the contractor verbs). The person takes it over
 * through the same single-use claim link colleagues use
 * (`auth/claim-invites.ts`), sent to the address given here.
 *
 * ⚠️ Mirrors the address bookkeeping of `/api/auth/invite` (which store owns
 * addresses on which runtime). If that route grows a rule, this needs it too —
 * a shared `provisionStaffAccount` is the extraction to make when a third
 * caller appears.
 */

import { and, eq } from 'drizzle-orm'
import { account, accountIdentity, db, sharedAuthUser, user as userTable } from '@/lib/db'
import { generateStaffCode } from '@/lib/auth/code-generation'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { attachInvitedEmail } from '@/lib/auth/shared/identity'
import { CONTRACTOR_ROLE } from '@/lib/auth/role-policy'
import { userWorldFilter, viewerWorld, type WorldViewer } from '@/lib/simulation/world'

export type ProvisionResult =
  { ok: true; userId: string } | { ok: false; error: 'emailTaken' | 'codeExhausted' }

/** `viewer` is who provisions: a /demo persona's contractor stays simulated. */
export async function provisionInspector(
  viewer: WorldViewer,
  input: {
    name: string
    email: string
  },
): Promise<ProvisionResult> {
  const email = input.email.trim().toLowerCase()

  const taken = sharedAuthEnabled()
    ? await db.query.sharedAuthUser.findFirst({
        where: eq(sharedAuthUser.email, email),
        columns: { id: true },
      })
    : await db.query.account.findFirst({ where: eq(account.email, email), columns: { id: true } })
  if (taken) return { ok: false, error: 'emailTaken' }

  let code: string | null = null
  for (let attempt = 0; attempt < 5 && !code; attempt++) {
    const candidate = generateStaffCode()
    const existing = await db.query.user.findFirst({
      where: eq(userTable.code, candidate),
      columns: { id: true },
    })
    if (!existing) code = candidate
  }
  if (!code) return { ok: false, error: 'codeExhausted' }
  const staffCode = code

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(userTable)
      .values({
        code: staffCode,
        name: input.name.trim(),
        role: CONTRACTOR_ROLE,
        scope: 'OWN_DOMAIN',
        isSystemAdmin: false,
        // Contractors only ever see the units of their own visits; the stored
        // value states that too, for any reader that looks at the row alone.
        siteAccess: 'ASSIGNED_UNITS',
        active: true,
        isSimulated: viewerWorld(viewer),
      })
      .returning({ id: userTable.id })
    if (!sharedAuthEnabled()) {
      await tx.insert(account).values({ email, userId: row.id })
    }
    return row
  })

  if (sharedAuthEnabled()) {
    const attached = await attachInvitedEmail('staff', created.id, email)
    if (attached !== 'attached') {
      await db.update(userTable).set({ active: false }).where(eq(userTable.id, created.id))
      return { ok: false, error: 'emailTaken' }
    }
  }
  return { ok: true, userId: created.id }
}

/** The address a staff member (here: an inspector) is reached at, if any. */
export async function staffEmail(userId: string): Promise<string | null> {
  if (sharedAuthEnabled()) {
    const mapped = await db
      .select({ email: sharedAuthUser.email })
      .from(accountIdentity)
      .innerJoin(sharedAuthUser, eq(sharedAuthUser.id, accountIdentity.sharedUserId))
      .where(eq(accountIdentity.staffId, userId))
      .limit(1)
    const email = mapped[0]?.email
    // Reserved placeholders end in .invalid and reach nobody.
    return email && !email.endsWith('.invalid') ? email : null
  }
  const row = await db.query.account.findFirst({
    where: eq(account.userId, userId),
    columns: { email: true },
  })
  return row?.email ?? null
}

/** Active inspectors of the viewer's world, for the scheduling picker. Names only. */
export async function listInspectors(viewer: WorldViewer): Promise<{ id: string; name: string }[]> {
  return db.query.user.findMany({
    where: and(
      eq(userTable.role, CONTRACTOR_ROLE),
      eq(userTable.active, true),
      userWorldFilter(viewer),
    ),
    columns: { id: true, name: true },
    orderBy: (u, { asc }) => [asc(u.name)],
  })
}
