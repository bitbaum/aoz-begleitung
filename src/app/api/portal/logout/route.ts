import { redirect } from 'next/navigation'
import { endSharedSession, getSharedIdentities } from '@/lib/auth/shared/session'

export async function POST() {
  // A /demo persona goes back to /demo to pick the next role.
  const isPersona = (await getSharedIdentities()).resident?.isSimulated === true
  await endSharedSession()
  redirect(isPersona ? '/demo' : '/portal')
}
