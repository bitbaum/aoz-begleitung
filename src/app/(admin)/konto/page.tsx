import type { Metadata } from 'next'
import { AccountSecurity } from '@/components/auth/AccountSecurity'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { eq } from 'drizzle-orm'
import { requireStaffAuth } from '@/lib/auth'
import { db, user as userTable } from '@/lib/db'
import { StaffProfileForm } from '@/components/auth/StaffProfileForm'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { BRAND } from '@/lib/config/brand'
import { ACCOUNT_SECURITY_LABELS } from '@/lib/constants/labels'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: ACCOUNT_SECURITY_LABELS.title }

/**
 * A staff member's own account: the profile clients see on «Mein Team» (F4),
 * and their sign-in methods (AccountKit's panel).
 */
export default async function StaffAccountPage() {
  const me = await requireStaffAuth()
  const profile = await db.query.user.findFirst({
    where: eq(userTable.id, me.id),
    columns: { bio: true, languages: true, reachability: true },
  })
  return (
    <PageShell>
      <PageHeader
        title={ACCOUNT_SECURITY_LABELS.title}
        description={ACCOUNT_SECURITY_LABELS.description}
      />
      <StaffProfileForm
        bio={profile?.bio ?? null}
        languages={profile?.languages ?? []}
        reachability={profile?.reachability ?? null}
      />
      {sharedAuthEnabled() ? (
        <AccountSecurity
          locale="de"
          accountPath="/konto"
          homePath="/"
          words={{
            deletion: ACCOUNT_SECURITY_LABELS.deletion(BRAND.shortName),
            help: ACCOUNT_SECURITY_LABELS.help,
          }}
          simulated={me.isSimulated === true}
        />
      ) : (
        <p className="alert-info">{ACCOUNT_SECURITY_LABELS.unavailable}</p>
      )}
    </PageShell>
  )
}
