import { db, sharedAuthUser, user as userTable, isUniqueViolation } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { DatabaseError } from 'pg'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import {
  ASSIGNABLE_STAFF_ROLES,
  NARROWEST_CAPABILITIES,
  hasPermission,
  isStaffRole,
  isStaffScope,
  type StaffRole,
  type StaffScopeId,
} from '@/lib/auth/role-policy'
import { EMAIL_CONFIG } from '@/lib/email/config'
import { sendEmail } from '@/lib/email/service'
import { staffInviteEmail } from '@/lib/email/templates'
import { claimPath, issueClaimInvite } from '@/lib/auth/claim-invites'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { generateStaffCode } from '@/lib/auth/code-generation'
import { checkRateLimit, recordLoginAttempt, getClientIp } from '@/lib/auth/rate-limit'
import { logger } from '@/lib/logger'
import { attachInvitedEmail } from '@/lib/auth/shared/identity'

/**
 * The violated constraint name from a pg unique-violation, walking wrapped
 * causes (drizzle wraps the driver error). Prisma exposed the violated
 * COLUMNS via `error.meta.target`; pg names the CONSTRAINT instead
 * ('users_email_unique' / 'User_code_key').
 */
function uniqueViolationConstraint(error: unknown): string | undefined {
  if (error instanceof DatabaseError) return error.constraint
  if (error instanceof Error && error.cause !== undefined) {
    return uniqueViolationConstraint(error.cause)
  }
  return undefined
}

/**
 * POST /api/auth/invite
 * Invite a new staff member by email.
 * Creates the colleague's record and a single-use link to take the account over,
 * mailed to them and returned to the administrator to pass on.
 *
 * Body: { email: string, name: string, role?: StaffRole }
 * Requires: users:manage
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)

  const rateCheck = checkRateLimit(ip)
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.RATE_LIMITED, retryAfter: rateCheck.retryAfter },
      { status: 429 },
    )
  }

  const currentUser = await getCurrentUser()
  if (!currentUser) {
    recordLoginAttempt(ip)
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.AUTH_REQUIRED },
      { status: 401 },
    )
  }

  if (!hasPermission(currentUser, 'users:manage')) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS },
      { status: 403 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    recordLoginAttempt(ip)
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_REQUEST },
      { status: 400 },
    )
  }

  const {
    email,
    name,
    role: rawRole,
    scope: rawScope,
  } = body as { email?: string; name?: string; role?: string; scope?: string }

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    recordLoginAttempt(ip)
    return NextResponse.json(
      { success: false, error: 'Gültige E-Mail-Adresse erforderlich' },
      { status: 400 },
    )
  }

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    recordLoginAttempt(ip)
    return NextResponse.json(
      { success: false, error: 'Name ist erforderlich (mindestens 2 Zeichen)' },
      { status: 400 },
    )
  }

  // ASSIGNABLE, not `isStaffRole`: the latter accepts ADMIN, the retired
  // all-in-one role, and this form must never mint a new one.
  const assignable = ASSIGNABLE_STAFF_ROLES as readonly string[]
  if (rawRole !== undefined && !assignable.includes(rawRole)) {
    recordLoginAttempt(ip)
    return NextResponse.json({ success: false, error: 'Ungültige Rolle' }, { status: 400 })
  }
  const role: StaffRole = rawRole && isStaffRole(rawRole) ? rawRole : 'BETREUUNG'

  // Reach is stated, administration is not.
  //
  // `scope` belongs here because the team cannot otherwise be described: the
  // only way to create the all-domains Betreuerin — a Betreuerin who ALSO covers every domain —
  // was to pick "Leitung" from a dropdown that should not have offered it. That
  // is WHY the retired role survived in the UI, and removing the option without
  // adding this would have taken away the only way to express that shape.
  //
  // `isSystemAdmin` deliberately stays false and unexposed. Running the houses
  // is not reconfiguring the product; granting that is a rare, deliberate act
  // and does not belong on the form used to add a colleague.
  const scope: StaffScopeId =
    typeof rawScope === 'string' && isStaffScope(rawScope) ? rawScope : 'OWN_DOMAIN'
  if (rawScope !== undefined && typeof rawScope === 'string' && !isStaffScope(rawScope)) {
    recordLoginAttempt(ip)
    return NextResponse.json({ success: false, error: 'Ungültige Reichweite' }, { status: 400 })
  }

  // Generate a unique code
  let code: string | null = null
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateStaffCode()
    const existing = await db.query.user.findFirst({ where: eq(userTable.code, candidate) })
    if (!existing) {
      code = candidate
      break
    }
  }
  if (!code) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.CODE_GENERATION_ERROR },
      { status: 500 },
    )
  }

  const existingEmail = await db.query.sharedAuthUser.findFirst({
    where: eq(sharedAuthUser.email, email.toLowerCase()),
    columns: { id: true },
  })
  if (existingEmail) {
    return NextResponse.json(
      { success: false, error: 'Diese E-Mail-Adresse ist bereits registriert' },
      { status: 409 },
    )
  }

  // Create user
  let user
  try {
    const [created] = await db
      .insert(userTable)
      .values({
        code,
        name: name.trim(),
        role,
        // Reach as chosen; administration never. Both stated rather than
        // inherited from the column defaults, so a future change to those
        // cannot quietly widen every invite.
        scope,
        isSystemAdmin: NARROWEST_CAPABILITIES.isSystemAdmin,
        active: true,
      })
      .returning({ id: userTable.id, name: userTable.name })
    user = created
    // Unverified: a claim with this address, or recovery through it, gives the
    // colleague their first password, and the mailbox proves it.
    if ((await attachInvitedEmail('staff', user.id, email)) !== 'attached') {
      // No half-made colleague may stay behind: a second try would add another.
      await db.delete(userTable).where(eq(userTable.id, user.id))
      return NextResponse.json(
        { success: false, error: 'Diese E-Mail-Adresse ist bereits registriert' },
        { status: 409 },
      )
    }
  } catch (error) {
    // Race between pre-check and insert: surface conflict explicitly.
    if (isUniqueViolation(error)) {
      const constraint = uniqueViolationConstraint(error)
      const message = constraint?.includes('email')
        ? 'Diese E-Mail-Adresse ist bereits registriert'
        : 'Dieser Code ist bereits vergeben'
      return NextResponse.json({ success: false, error: message }, { status: 409 })
    }
    logger.errorWithCause('Failed to invite staff user', error, { email })
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_ERROR }, { status: 500 })
  }

  // Fire-and-forget email send. The admin caller shouldn't wait on Brevo —
  // the user record is already created. Failures are logged by sendEmail.
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'
  const claim = await issueClaimInvite(user.id, currentUser.id)
  if (!claim.ok) {
    logger.error('No claim link for a new colleague', { userId: user.id, reason: claim.reason })
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_ERROR }, { status: 500 })
  }
  const claimUrl = `${appUrl}${claimPath(claim.token)}`
  const { subject, html } = staffInviteEmail({ invitedByName: currentUser.name, claimUrl })

  sendEmail([email], subject, html).catch((err) =>
    logger.errorWithCause('Failed to send staff invite email', err, { userId: user.id }),
  )

  return NextResponse.json({
    success: true,
    user: { id: user.id, name: user.name, email: email.toLowerCase() },
    // Whether mail is set up at all. Delivery itself cannot be awaited without
    // hanging the form, so the administrator always gets the link as well.
    emailSent: EMAIL_CONFIG.enabled,
    claimUrl,
  })
}
