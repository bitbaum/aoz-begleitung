import { NextRequest, NextResponse } from 'next/server'
import { and, count, eq } from 'drizzle-orm'
import { z } from 'zod'
import { authorizeStaff } from '@/lib/auth'
import {
  ASSIGNABLE_STAFF_ROLES,
  STAFF_SCOPES,
  effectiveScope,
  type StaffRole,
  type StaffScopeId,
} from '@/lib/auth/role-policy'
import { db, accountIdentity, sharedAuthSession, user as userTable } from '@/lib/db'
import { inViewerWorld, userWorldFilter } from '@/lib/simulation/world'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'

const UpdateStaffSchema = z
  .object({
    name: z.string().trim().min(2, 'Name muss mindestens 2 Zeichen lang sein').max(120).optional(),
    role: z.enum([...ASSIGNABLE_STAFF_ROLES] as [StaffRole, ...StaffRole[]]).optional(),
    scope: z.enum([...STAFF_SCOPES] as [StaffScopeId, ...StaffScopeId[]]).optional(),
    isSystemAdmin: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.role !== undefined ||
      v.scope !== undefined ||
      v.isSystemAdmin !== undefined ||
      v.active !== undefined,
    { message: 'Keine Änderungen angegeben' },
  )

/**
 * PATCH /api/staff/[id]
 *
 * Full colleague lifecycle & RBAC management for system administrators
 * (`users:manage`): update display name, role, domain scope, system-admin flag,
 * or deactivate/reactivate an account — strictly inside the caller's world and
 * guarded against self-lockout or removing the last active system administrator.
 */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authorizeStaff('users:manage')
  if (!auth.ok) {
    return NextResponse.json(
      {
        success: false,
        error:
          auth.status === 401
            ? ERROR_MESSAGES.NOT_AUTHENTICATED
            : ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS,
      },
      { status: auth.status },
    )
  }
  const actor = auth.user

  const { id } = await context.params
  if (!id || id.length > 128) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_REQUEST },
      { status: 400 },
    )
  }

  const parsed = UpdateStaffSchema.safeParse(rawBody)
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? ERROR_MESSAGES.INVALID_INPUT
    return NextResponse.json({ success: false, error: msg }, { status: 400 })
  }
  const input = parsed.data

  const target = await db.query.user.findFirst({
    where: eq(userTable.id, id),
    columns: {
      id: true,
      name: true,
      role: true,
      scope: true,
      isSystemAdmin: true,
      active: true,
      isSimulated: true,
    },
  })

  if (!target || !inViewerWorld(actor, target)) {
    return NextResponse.json(
      { success: false, error: 'Mitarbeitende*r nicht gefunden' },
      { status: 404 },
    )
  }

  if (target.id === actor.id && input.active === false) {
    return NextResponse.json(
      { success: false, error: 'Sie können Ihr eigenes Konto nicht deaktivieren' },
      { status: 400 },
    )
  }

  if (target.id === actor.id && input.isSystemAdmin === false) {
    return NextResponse.json(
      { success: false, error: 'Sie können sich selbst die Systemadministration nicht entziehen' },
      { status: 400 },
    )
  }

  const nextIsSystemAdmin = input.isSystemAdmin ?? target.isSystemAdmin
  const nextActive = input.active ?? target.active
  const losingAdminSeat =
    target.active && target.isSystemAdmin && (!nextActive || !nextIsSystemAdmin)

  if (losingAdminSeat) {
    const [{ total }] = await db
      .select({ total: count() })
      .from(userTable)
      .where(
        and(userWorldFilter(actor), eq(userTable.active, true), eq(userTable.isSystemAdmin, true)),
      )

    if (Number(total) <= 1) {
      return NextResponse.json(
        {
          success: false,
          error: 'Mindestens eine aktive Person muss die Systemadministration behalten',
        },
        { status: 400 },
      )
    }
  }

  const nextName = input.name ?? target.name
  const nextRole = input.role ?? target.role
  const nextScope = effectiveScope({
    scope: input.scope ?? target.scope,
    isSystemAdmin: nextIsSystemAdmin,
  })

  try {
    const [updated] = await db
      .update(userTable)
      .set({
        name: nextName,
        role: nextRole,
        scope: nextScope,
        isSystemAdmin: nextIsSystemAdmin,
        active: nextActive,
      })
      .where(eq(userTable.id, target.id))
      .returning({
        id: userTable.id,
        name: userTable.name,
        role: userTable.role,
        scope: userTable.scope,
        isSystemAdmin: userTable.isSystemAdmin,
        active: userTable.active,
      })

    // Immediately terminate active shared sessions when offboarding a colleague.
    if (target.active && !nextActive) {
      const mapping = await db.query.accountIdentity.findFirst({
        where: eq(accountIdentity.staffId, target.id),
        columns: { sharedUserId: true },
      })
      if (mapping) {
        await db.delete(sharedAuthSession).where(eq(sharedAuthSession.userId, mapping.sharedUserId))
      }
    }

    await logAudit({
      userId: actor.id,
      action: 'UPDATE',
      entity: 'STAFF_USER',
      entityId: target.id,
      changes: {
        before: {
          name: target.name,
          role: target.role,
          scope: target.scope,
          isSystemAdmin: target.isSystemAdmin,
          active: target.active,
        },
        after: {
          name: updated.name,
          role: updated.role,
          scope: updated.scope,
          isSystemAdmin: updated.isSystemAdmin,
          active: updated.active,
        },
      },
    })

    return NextResponse.json({ success: true, user: updated })
  } catch (error) {
    logger.errorWithCause('Failed to update staff member', error, { targetId: target.id })
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_ERROR }, { status: 500 })
  }
}
