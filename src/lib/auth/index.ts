/**
 * Who is signed in, and what they may do. The session itself is AccountKit's
 * (`shared/runtime.ts`); every privilege is read from the rows on each request
 * (`shared/identity.ts`), so taking one away works at once.
 */
import { redirect } from 'next/navigation'
import {
  canRoleAccess,
  hasPermission,
  isVolunteerRole,
  type StaffCapabilities,
  type StaffPermission,
  type StaffRole,
} from './role-policy'
import type { SiteCapabilities } from './site-access'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { getSharedIdentities } from './shared/session'

// Re-export types
export type { StaffRole, StaffPermission }
export { hasPermission, canRoleAccess, STAFF_ROLES, isStaffRole } from './role-policy'

// Types for auth
/** The signed-in staff member, with everything a permission question needs. */
export interface AuthUser extends StaffCapabilities, SiteCapabilities {
  id: string
  /** Empty for somebody who has no address of their own yet. */
  email: string
  name: string
  role: StaffRole
  /**
   * Who opened this view, or null when the session is the person's own.
   *
   * REQUIRED, not optional — the same rule `NamedResident.displayName`
   * follows, for the same reason. `null` means "this is my own session"; a
   * missing field would mean "nobody asked", and a banner that decides whether
   * to warn you must never confuse those two. Optional here would let a caller
   * construct an AuthUser that type-checks while silently claiming to be a
   * real session.
   */
  impersonatorId: string | null
}

export interface AuthResident {
  id: string
  code: string
  /** A simulated client (`Resident.isSimulated`): the /demo Klient*in persona. */
  isSimulated?: boolean
}

/**
 * The signed-in staff member, or null.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  // S4: a tandem volunteer signs in through the staff machinery but is NOT
  // staff. Filtering here, once, means every staff page, action and API
  // route that asks "who is signed in?" gets `null` for a volunteer — none of
  // them has to remember. Their own area asks `getCurrentVolunteer()`.
  const session = await readStaffSession()
  return session && isVolunteerRole(session.role) ? null : session
}

/** S4: the signed-in tandem volunteer, or null. Only `/freiwillig` asks this. */
export async function getCurrentVolunteer(): Promise<AuthUser | null> {
  const session = await readStaffSession()
  return session && isVolunteerRole(session.role) ? session : null
}

async function readStaffSession(): Promise<AuthUser | null> {
  return (await getSharedIdentities()).staff
}

/** The signed-in client, or null. */
export async function getCurrentResident(): Promise<AuthResident | null> {
  return (await getSharedIdentities()).resident
}

/**
 * Whether a staff session is present, for navigation (offering the switch to
 * the staff side). Not an authorization check: pages still call getCurrentUser.
 */
export async function hasStaffSession(): Promise<boolean> {
  return (await getSharedIdentities()).staff !== null
}

/**
 * Require authenticated staff user — throws if not logged in.
 * Use as first line in all mutation server actions.
 */
export async function requireStaffAuth(): Promise<AuthUser> {
  const user = await getCurrentUser()
  if (!user) {
    throw new Error(ERROR_MESSAGES.AUTH_REQUIRED)
  }
  return user
}

/**
 * Check if current user has required role
 * Throws error if not authenticated or insufficient permissions
 */
export async function requireRole(allowedRoles: AuthUser['role'][]): Promise<AuthUser> {
  const user = await getCurrentUser()

  if (!user) {
    throw new Error(ERROR_MESSAGES.AUTH_REQUIRED)
  }

  if (!canRoleAccess(allowedRoles, user.role)) {
    throw new Error(ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS)
  }

  return user
}

/**
 * Check if current user has required permission
 */
/**
 * Page-level permission gate. REDIRECTS rather than throws.
 *
 * It used to `throw new Error(...)`, which the (admin) error boundary caught
 * and rendered as "Etwas ist schiefgelaufen … Bitte versuchen Sie es erneut".
 * A Jobcoach clicking a button the app itself offered was told the software
 * had failed and asked to retry something that can never succeed.
 *
 * Throwing cannot be rescued at the boundary either: Next strips
 * server-component error messages in production, so `error.tsx` genuinely
 * cannot tell a denial from a real fault. The reliable place to decide is
 * here, where the answer is still known — hence a redirect to a real page
 * that explains what was needed and who has it.
 *
 * @see app/(admin)/kein-zugriff/page.tsx
 * @see authorizeStaff for the API-route form, which returns 401/403 instead.
 */
export async function requirePermission(permission: StaffPermission): Promise<AuthUser> {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/login')
  }

  if (!hasPermission(user, permission)) {
    redirect(`/kein-zugriff?needs=${encodeURIComponent(permission)}`)
  }

  return user
}

/**
 * API-route form of the same check: 401 if nobody is signed in, 403 if the
 * role cannot do this. Callers return the status without throwing into HTML.
 */
export async function authorizeStaff(
  permission: StaffPermission,
): Promise<{ ok: true; user: AuthUser } | { ok: false; status: 401 | 403 }> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, status: 401 }
  if (!hasPermission(user, permission)) return { ok: false, status: 403 }
  return { ok: true, user }
}

/**
 * Check if current request is from authenticated staff
 */
export async function isAuthenticated(): Promise<boolean> {
  const user = await getCurrentUser()
  return user !== null
}
