import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getRequestTranslator } from '@/lib/i18n/request'
import { getPortalResident, requireResidentCookie } from '@/lib/portal-auth'
import { listUpcomingResidentAppointments } from '@/lib/actions/care'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { PortalWhoHelps } from '@/components/portal/PortalWhoHelps'
import { PortalAppointmentsCard } from '@/components/portal/PortalAppointmentsCard'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.team') }
}
export const dynamic = 'force-dynamic'

/**
 * «Mein Team»: the people who accompany me, my next appointments with them,
 * and the one way to reach them. Reads only the signed-in client's own team
 * (`loadMyHelpers`), so it is in their world by
 * construction.
 */
export default async function PortalTeamPage() {
  await requireResidentCookie('/login')
  const { t } = await getRequestTranslator()
  const me = await getPortalResident()
  if (!me) redirect('/login')

  const appointments = await listUpcomingResidentAppointments(me.id)

  return (
    <PageShell>
      <PageHeader
        title={t('nav.team')}
        description={t('team.intro')}
        actions={
          <Link
            href="/portal/messages"
            className="btn-primary min-h-[44px] inline-flex items-center"
          >
            {t('team.write')}
          </Link>
        }
      />

      {/* Everyone on my team, each one tap from a message addressed to them. */}
      <PortalWhoHelps area="team" t={t} />

      <div id="termine" data-guide="dates" className="scroll-mt-24">
        <PortalAppointmentsCard
          canRequest
          title={t('care.appointments')}
          empty={t('care.appointmentsEmpty')}
          appointments={appointments}
        />
      </div>
    </PageShell>
  )
}
