/**
 * Who may open `/demo`: a browser that typed the access code, or a real
 * colleague who may open the back office. The second is signed in already, so
 * asking them for a code as well protected nothing and locked the owner out
 * (2026-12-24). A persona never counts: it is what the door leads to.
 */
import { cookies } from 'next/headers'
import { getCurrentUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { DEMO_UNLOCK_COOKIE, DEMO_UNLOCK_TTL_MS, isUnlocked, signUnlock } from './demo-ticket'

export async function mayOpenDemo(): Promise<boolean> {
  if (isUnlocked((await cookies()).get(DEMO_UNLOCK_COOKIE)?.value)) return true
  const viewer = await getCurrentUser()
  return viewer !== null && !viewer.isSimulated && hasPermission(viewer, 'office:read')
}

/** The cookie that keeps the demo open for this browser, also as a persona. */
export function unlockCookie() {
  return {
    name: DEMO_UNLOCK_COOKIE,
    value: signUnlock(),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: Math.floor(DEMO_UNLOCK_TTL_MS / 1000),
  }
}
