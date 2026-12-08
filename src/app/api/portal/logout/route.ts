import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { RESIDENT_COOKIE } from '@/lib/portal-auth'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { endSharedSession, getSharedIdentities } from '@/lib/auth/shared/session'

export async function POST() {
  // A /demo persona goes back to /demo to pick the next role.
  let next = '/portal'
  if (sharedAuthEnabled()) {
    if ((await getSharedIdentities()).resident?.isSimulated) next = '/demo'
    await endSharedSession()
  }
  const cookieStore = await cookies()
  cookieStore.delete(RESIDENT_COOKIE)
  redirect(next)
}
