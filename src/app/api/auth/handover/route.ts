import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db, user as userTable } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { sendEmail } from '@/lib/email/service'
import { EMAIL_CONFIG } from '@/lib/email/config'
import { staffInviteEmail } from '@/lib/email/templates'
import { claimPath, issueClaimInvite } from '@/lib/auth/claim-invites'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { HANDOVER_LABELS } from '@/lib/constants/labels/handover'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { attachInvitedEmail } from '@/lib/auth/shared/identity'

/**
 * Give a colleague who already has a staff record their own login.
 *
 * POST { userId, email }
 *
 * `/api/auth/invite` creates a NEW colleague; this is for one who exists and
 * has no address on file. The address goes on their login unconfirmed, and
 * their single-use claim link goes to that mailbox. Nobody's login code is
 * read or shown on the way.
 */
export async function POST(request: NextRequest) {
  const currentUser = await getCurrentUser()
  if (!currentUser) {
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

  // Refuse LOUDLY rather than reporting a send that cannot happen: the
  // administrator would believe the colleague has access and stop chasing it.
  if (!EMAIL_CONFIG.enabled) {
    return NextResponse.json(
      { success: false, error: HANDOVER_LABELS.emailDisabled },
      { status: 503 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_REQUEST },
      { status: 400 },
    )
  }

  const { userId, email: rawEmail } = body as { userId?: string; email?: string }
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : ''

  if (!userId || typeof userId !== 'string') {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_REQUEST },
      { status: 400 },
    )
  }
  if (!email || !email.includes('@')) {
    return NextResponse.json(
      { success: false, error: HANDOVER_LABELS.emailInvalid },
      { status: 400 },
    )
  }

  const target = await db.query.user.findFirst({
    where: eq(userTable.id, userId),
    columns: { id: true, active: true },
  })

  if (!target) {
    return NextResponse.json(
      { success: false, error: HANDOVER_LABELS.unknownUser },
      { status: 404 },
    )
  }
  if (!target.active) {
    return NextResponse.json(
      { success: false, error: HANDOVER_LABELS.inactiveUser },
      { status: 409 },
    )
  }

  // An address somebody already signs in with is never moved here: that would
  // hand control of an account to another mailbox.
  let attached: Awaited<ReturnType<typeof attachInvitedEmail>>
  try {
    attached = await attachInvitedEmail('staff', target.id, email)
  } catch (error) {
    logger.errorWithCause('Failed to attach email to staff user', error, { userId: target.id })
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_ERROR }, { status: 500 })
  }
  if (attached !== 'attached') {
    return NextResponse.json(
      {
        success: false,
        error:
          attached === 'has_email' ? HANDOVER_LABELS.alreadyHasEmail : HANDOVER_LABELS.emailTaken,
      },
      { status: 409 },
    )
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'
  const claim = await issueClaimInvite(target.id, currentUser.id)
  if (!claim.ok) {
    return NextResponse.json(
      { success: false, error: HANDOVER_LABELS.alreadyHasEmail },
      { status: 409 },
    )
  }
  const { subject, html } = staffInviteEmail({
    invitedByName: currentUser.name,
    claimUrl: `${appUrl}${claimPath(claim.token)}`,
  })

  // AWAITED, unlike /api/auth/invite's fire-and-forget. There the user record
  // is the deliverable and the mail is a convenience; here the mail IS the
  // deliverable, and reporting success before knowing it left would be the
  // same optimistic lie this route refuses to tell when the transport is off.
  const sent = await sendEmail([email], subject, html).catch((error: unknown) => {
    logger.errorWithCause('Failed to send staff handover email', error, { userId: target.id })
    return false
  })

  await logAudit({
    action: 'UPDATE',
    entity: 'STAFF_USER',
    entityId: target.id,
    userId: currentUser.id,
    reason: `Zugang übergeben an ${email}`,
  })

  if (!sent) {
    // The address is now on file and the colleague can
    // use "Passwort vergessen?" unaided. Say plainly that the mail did not go,
    // rather than reporting a success that leaves someone waiting for it.
    return NextResponse.json({ success: false, error: HANDOVER_LABELS.sendFailed }, { status: 502 })
  }

  return NextResponse.json({ success: true, email })
}
