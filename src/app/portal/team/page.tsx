import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getRequestTranslator } from '@/lib/i18n/request'
import { getPortalResident, requireResidentCookie } from '@/lib/portal-auth'
import { getCareTeam, listUpcomingResidentAppointments } from '@/lib/actions/care'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { CareTeamCard } from '@/components/residents/CareTeamCard'
import { PortalAppointmentsCard } from '@/components/portal/PortalAppointmentsCard'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.team') }
}
export const dynamic = 'force-dynamic'

/**
 * «Mein Team»: the people who accompany me, my next appointments with them,
 * and the one way to reach them. Reads only the signed-in client's own team
 * (`getCareTeam` checks staff-or-self), so it is in their world by
 * construction.
 */
export default async function PortalTeamPage() {
  await requireResidentCookie('/login')
  const { t } = await getRequestTranslator()
  const me = await getPortalResident()
  if (!me) redirect('/login')

  const [seats, appointments] = await Promise.all([
    getCareTeam(me.id),
    listUpcomingResidentAppointments(me.id),
  ])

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

      <CareTeamCard
        seats={seats}
        title={t('care.title')}
        subtitle={t('care.subtitle')}
        empty={t('care.empty')}
        roleLabels={{
          HOUSING: t('care.housing'),
          SOCIAL: t('care.social'),
          JOB: t('care.job'),
          VOLUNTEERING: t('care.volunteering'),
        }}
      />

      <PortalAppointmentsCard
        canRequest
        title={t('care.appointments')}
        empty={t('care.appointmentsEmpty')}
        appointments={appointments}
      />
    </PageShell>
  )
}
