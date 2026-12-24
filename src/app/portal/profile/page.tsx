import { hasModule } from '@/lib/config/brand'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { redirect } from 'next/navigation'
import { db, resident as residentTable } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { requireResidentCookie } from '@/lib/portal-auth'
import { ProfileForm } from '@/components/portal/ProfileForm'
import { MailListSwitches } from '@/components/portal/MailListSwitches'
import { listsLeft } from '@/lib/notifications/deliver'
import { RESIDENT_LISTS } from '@/lib/notifications/lists'
import { PhotoUploader } from '@/components/portal/PhotoUploader'
import { getRequestTranslator } from '@/lib/i18n/request'
import { buildProfileLabels } from '@/lib/i18n/portal-surfaces'
import { careerTranslator } from '@/lib/i18n/career-labels'
import { getCareTeam, listUpcomingResidentAppointments } from '@/lib/actions/care'
import { PortalTeamSheet } from '@/components/portal/PortalTeamSheet'
import { PortalAppointmentsCard } from '@/components/portal/PortalAppointmentsCard'
import { SuccessToast } from '@/components/ui/SuccessToast'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('profile.title') }
}

export default async function PortalProfilePage() {
  const residentCode = await requireResidentCookie('/login')
  const { t } = await getRequestTranslator()
  const L = buildProfileLabels(t)
  const C = careerTranslator(t)

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    columns: {
      id: true,
      code: true,
      displayName: true,
      bio: true,
      profileVisibility: true,
    },
    with: {
      photo: { columns: { updatedAt: true } },
    },
  })
  if (!resident) redirect('/login')
  const [careSeats, upcomingAppointments, left] = await Promise.all([
    getCareTeam(resident.id),
    listUpcomingResidentAppointments(resident.id),
    listsLeft({ kind: 'resident', id: resident.id }),
  ])

  return (
    <div>
      <SuccessToast
        triggers={[
          { param: 'saved', message: L.savedToast },
          { param: 'photoUpdated', message: L.photoUpdatedToast },
          { param: 'photoRemoved', message: L.photoRemovedToast },
        ]}
      />
      <div className="mb-6">
        <h1 className="page-title">{t('nav.profile')}</h1>
        <p className="text-ui-muted mt-1">{L.subtitle}</p>
      </div>

      <div className="card mb-6">
        <p className="eyebrow">{L.codeLabel}</p>
        {/* This card IS the login code. resident-code-intentional */}
        <p className="numeric text-lg text-ui-text mt-1">{resident.code}</p>
        <p className="text-sm text-ui-muted mt-1">{L.codeHint}</p>
      </div>

      <div className="card mb-6">
        <h2 className="text-lg font-semibold text-ui-text mb-1">{L.photoLabel}</h2>
        <p className="text-sm text-ui-muted mb-4">{L.photoHint}</p>
        <PhotoUploader
          resident={{ id: resident.id, code: resident.code, displayName: resident.displayName }}
          photoVersion={resident.photo?.updatedAt?.toISOString() ?? null}
        />
      </div>

      {/* The career profile and CV live on their own page: long, and about
          work rather than about the household. */}
      {hasModule('integration') && (
        <Link
          href="/portal/profile/career"
          className="card mb-6 flex items-center justify-between gap-4 hover:border-ui-border-strong"
        >
          <span className="min-w-0">
            <span className="block text-lg font-semibold text-ui-text">{C('title')}</span>
            <span className="block text-sm text-ui-muted">{C('linkHint')}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-ui-muted rtl:rotate-180" aria-hidden />
        </Link>
      )}

      <div className="mb-6">
        <PortalTeamSheet seats={careSeats} t={t} />
      </div>

      <div className="mb-6">
        <PortalAppointmentsCard
          title={t('care.appointments')}
          empty={t('care.appointmentsEmpty')}
          appointments={upcomingAppointments}
        />
      </div>

      <div className="card">
        <ProfileForm
          displayName={resident.displayName ?? ''}
          bio={resident.bio ?? ''}
          profileVisibility={resident.profileVisibility}
        />
        <p className="text-xs text-ui-muted mt-4">{L.visibleTo}</p>
      </div>

      <section id="mails" aria-labelledby="mails-title" className="card mt-6 scroll-mt-24">
        <h2 id="mails-title" className="text-lg font-semibold text-ui-text mb-1">
          {t('profile.mail.title')}
        </h2>
        <p className="text-sm text-ui-muted mb-4">{t('profile.mail.hint')}</p>
        <MailListSwitches lists={RESIDENT_LISTS.map((id) => ({ id, on: !left.includes(id) }))} />
      </section>
    </div>
  )
}
