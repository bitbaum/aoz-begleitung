/**
 * /api/auth/claim-invite — issue or revoke a personal claim link.
 *
 * A colleague's: `{ userId }`, requires `users:manage`.
 * A client's:    `{ residentId }`, requires `residents:write` (since login
 *                codes were retired, 2026-12, the only way a real client is
 *                attached to their profile).
 *
 * POST   → { success, data: { url, expiresAt } }  (earlier links revoked)
 * DELETE → { success }                             (all open links revoked)
 *
 * The raw link is returned exactly once, to the administrator who asked for it.
 */
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import {
  claimPath,
  issueClaimInvite,
  issueResidentClaimInvite,
  revokeClaimInvites,
  revokeResidentClaimInvites,
} from '@/lib/auth/claim-invites'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { CLAIM_INVITE_LABELS } from '@/lib/constants/labels'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'

type Target = { kind: 'staff'; id: string } | { kind: 'resident'; id: string }

type Authorised =
  { error: NextResponse } | { error: null; currentUser: { id: string }; target: Target }

function fail(error: string, status: number): { error: NextResponse } {
  return { error: NextResponse.json({ success: false, error }, { status }) }
}

async function authorise(request: NextRequest): Promise<Authorised> {
  const currentUser = await getCurrentUser()
  if (!currentUser) return fail(ERROR_MESSAGES.AUTH_REQUIRED, 401)
  let body: { userId?: unknown; residentId?: unknown } = {}
  try {
    body = ((await request.json()) as typeof body) ?? {}
  } catch {
    // fall through
  }
  const target: Target | null =
    typeof body.userId === 'string' && body.userId
      ? { kind: 'staff', id: body.userId }
      : typeof body.residentId === 'string' && body.residentId
        ? { kind: 'resident', id: body.residentId }
        : null
  // The permission depends on WHOSE link it is; checked before the body is
  // trusted for anything else.
  const needs = target?.kind === 'resident' ? 'residents:write' : 'users:manage'
  if (!hasPermission(currentUser, needs)) return fail(ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS, 403)
  if (!target) return fail(ERROR_MESSAGES.INVALID_REQUEST, 400)
  return { error: null, currentUser, target }
}

function appOrigin(request: NextRequest): string {
  return process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
}

export async function POST(request: NextRequest) {
  const auth = await authorise(request)
  if (auth.error) return auth.error
  try {
    const { target } = auth
    const result =
      target.kind === 'resident'
        ? await issueResidentClaimInvite(target.id, auth.currentUser.id)
        : await issueClaimInvite(target.id, auth.currentUser.id)
    if (!result.ok) {
      return result.reason === 'already_claimed'
        ? NextResponse.json(
            { success: false, error: CLAIM_INVITE_LABELS.alreadyClaimed },
            { status: 409 },
          )
        : NextResponse.json(
            { success: false, error: ERROR_MESSAGES.INVALID_REQUEST },
            { status: 404 },
          )
    }
    await logAudit({
      action: 'UPDATE',
      entity: target.kind === 'resident' ? 'RESIDENT' : 'STAFF_USER',
      entityId: target.id,
      userId: auth.currentUser.id,
      reason: 'Übernahme-Link erstellt',
    })
    return NextResponse.json({
      success: true,
      data: {
        url: `${appOrigin(request)}${claimPath(result.token)}`,
        expiresAt: result.expiresAt.toISOString(),
      },
    })
  } catch (error) {
    logger.errorWithCause('Claim link issue failed', error)
    return NextResponse.json({ success: false, error: CLAIM_INVITE_LABELS.failed }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await authorise(request)
  if (auth.error) return auth.error
  try {
    const { target } = auth
    if (target.kind === 'resident') await revokeResidentClaimInvites(target.id)
    else await revokeClaimInvites(target.id)
    await logAudit({
      action: 'UPDATE',
      entity: target.kind === 'resident' ? 'RESIDENT' : 'STAFF_USER',
      entityId: target.id,
      userId: auth.currentUser.id,
      reason: 'Übernahme-Link widerrufen',
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    logger.errorWithCause('Claim link revoke failed', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_ERROR }, { status: 500 })
  }
}
