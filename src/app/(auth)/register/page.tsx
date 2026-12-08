import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { LegacyRegister } from './LegacyRegister'

/**
 * Claiming a profile with its login code is retired (owner decision 2026-12):
 * a real person is attached to an existing profile only through a personal,
 * single-use claim link (`/claim?token=…`, issued by staff). With the shared
 * runtime this address leads to sign-in, which says how to get such a link;
 * old invitation links (`/register?code=…`) land there too. Without the shared
 * runtime (a rollback) the legacy screen answers.
 */
export default async function RegisterPage() {
  await connection()
  if (sharedAuthEnabled()) redirect('/login')
  return (
    <Suspense>
      <LegacyRegister />
    </Suspense>
  )
}
