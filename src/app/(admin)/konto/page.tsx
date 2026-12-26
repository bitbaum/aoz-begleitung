import type { Metadata } from 'next'
import { AccountSecurity } from '@/components/auth/AccountSecurity'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { eq } from 'drizzle-orm'
import Link from 'next/link'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { openOwnClientSide } from '@/lib/actions/own-client'
import { hasPermission, requireStaffAuth } from '@/lib/auth'
import { getPortalResident } from '@/lib/portal-auth'
import { STAFF_PROFILE_LABELS } from '@/lib/constants/labels/staff-profile'
import { db, user as userTable } from '@/lib/db'
import { StaffProfileForm } from '@/components/auth/StaffProfileForm'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { BRAND } from '@/lib/config/brand'
import { ACCOUNT_SECURITY_LABELS } from '@/lib/constants/labels'

const OWN = STAFF_PROFILE_LABELS.ownClient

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
  const mayOpenClientSide =
    sharedAuthEnabled() &&
    !me.impersonatorId &&
    !me.isSimulated &&
    hasPermission(me, 'users:manage')
  const hasClientSide = mayOpenClientSide && (await getPortalResident()) !== null
  return (
    <PageShell>
      <PageHeader
        title={ACCOUNT_SECURITY_LABELS.title}
        description={ACCOUNT_SECURITY_LABELS.description}
      />
      <StaffProfileForm
        name={me.name}
        bio={profile?.bio ?? null}
        languages={profile?.languages ?? []}
        reachability={profile?.reachability ?? null}
      />
      {mayOpenClientSide && (
        <section className="card space-y-3" aria-labelledby="own-client">
          <h2 id="own-client" className="text-lg font-semibold text-ui-text">
            {OWN.title}
          </h2>
          <p className="text-sm text-ui-muted">{OWN.intro}</p>
          {hasClientSide ? (
            <Link href="/portal" className="btn-outline min-h-[44px]">
              {OWN.go}
            </Link>
          ) : (
            <AnswerForm action={openOwnClientSide}>
              <button type="submit" className="btn-primary min-h-[44px]">
                {OWN.open}
              </button>
            </AnswerForm>
          )}
        </section>
      )}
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
