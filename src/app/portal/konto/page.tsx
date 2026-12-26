import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import { AccountSecurity } from '@/components/auth/AccountSecurity'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { db, resident as residentTable } from '@/lib/db'
import { getRequestTranslator } from '@/lib/i18n/request'
import { requireResidentCookie } from '@/lib/portal-auth'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.accountSecurity') }
}

/**
 * A resident's own sign-in methods (AccountKit's panel, in their language).
 */
export default async function ResidentAccountPage() {
  const code = await requireResidentCookie('/login')
  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, code),
    columns: { isSimulated: true },
  })
  const { locale, t } = await getRequestTranslator()
  return (
    <PageShell>
      <PageHeader title={t('nav.accountSecurity')} />
      <AccountSecurity
        locale={locale}
        accountPath="/portal/konto"
        homePath="/portal"
        words={{ deletion: t('accountSecurity.deletion'), help: t('accountSecurity.help') }}
        simulated={resident?.isSimulated === true}
      />
    </PageShell>
  )
}
