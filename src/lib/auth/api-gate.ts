import { NextResponse } from 'next/server'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { authorizeStaff, type AuthUser } from './index'
import type { StaffPermission } from './role-policy'

/**
 * The first lines of a staff API route: who is asking, and may they.
 *
 * A route that only asks "is somebody signed in" lets every kind of account
 * through, the external contractor included. Not signed in answers 401, signed
 * in without the permission 403, and the route returns `refusal` as it is.
 */
export async function staffGate(
  permission: StaffPermission,
): Promise<{ user: AuthUser; refusal?: undefined } | { user?: undefined; refusal: NextResponse }> {
  const gate = await authorizeStaff(permission)
  if (gate.ok) return { user: gate.user }
  return {
    refusal: NextResponse.json(
      {
        success: false,
        error:
          gate.status === 401
            ? ERROR_MESSAGES.NOT_AUTHENTICATED
            : ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS,
      },
      { status: gate.status },
    ),
  }
}
