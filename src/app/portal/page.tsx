import type { Metadata } from 'next'
import { getRequestTranslator } from '@/lib/i18n/request'
import {
  db,
  portalTourDismissal,
  resident as residentTable,
  placement,
  maintenanceRequest,
  satisfactionCheckIn,
  incident,
} from '@/lib/db'
import { eq, desc } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import { ClipboardCheck, Handshake, Home } from 'lucide-react'

// The portal's name is the brand's decision, not this file's — the tab used to
// say "Mein Bereich" while the nav in the same page said "Mein Zuhause".
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.overview') }
}
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { SatisfactionRating } from '@/components/portal/SatisfactionRating'
import { PortalTeamSheet } from '@/components/portal/PortalTeamSheet'
import { hasModule } from '@/lib/config/brand'
import { PageShell } from '@/components/ui/Page'
import { SheetLink } from '@/components/ui/Sheet'
import { pendingProposalCount } from '@/lib/data/opportunities'
import { PortalNewsSheet } from '@/components/portal/PortalNewsSheet'
import { trialCheckInsDue } from '@/lib/data/board'
import { unseenNotices } from '@/lib/notices/client'
import { tandemWaitingForClient } from '@/lib/tandem/waiting'
import { PortalQuickActions } from '@/components/portal/PortalQuickActions'
import { PortalPendingChores } from '@/components/portal/PortalPendingChores'
import { loadPendingChores } from '@/lib/chores/board'
import { PortalReportsCard } from '@/components/portal/PortalReportsCard'
import { PortalMarketplaceCard } from '@/components/portal/PortalMarketplaceCard'
import { listMyMarketplacePosts } from '@/lib/actions/marketplace'
import { PortalActivitiesCard } from '@/components/portal/PortalActivitiesCard'
import { listActivities } from '@/lib/data/activities'
import { requireResidentCookie } from '@/lib/portal-auth'
import { getUnitExpenseData } from '@/lib/expenses/data'
import { PortalExpensesCard } from '@/components/portal/PortalExpensesCard'
import { ResidentAvatar } from '@/components/portal/ResidentAvatar'
import { residentName } from '@/lib/utils/resident-name'
import { mergeResidentReports } from '@/lib/reports/resident-reports'
import { getCareTeam, listUpcomingResidentAppointments } from '@/lib/actions/care'
import { PortalAppointmentsCard } from '@/components/portal/PortalAppointmentsCard'
import { listPendingSurveys } from '@/lib/surveys/invitations'
import { surveyTextsForClient } from '@/lib/surveys/display'
import { PortalSurveyCard } from '@/components/portal/PortalSurveyCard'
import { PortalMoveInCard, PortalVisitNoticeCard } from '@/components/portal/PortalHousingOpsCards'
import { moveInForResident, upcomingVisitsForUnit } from '@/lib/housing-ops/queries'
import { residentPart } from '@/lib/housing-ops/move-in'
import { formatWindow } from '@/lib/housing-ops/format'
import { goalsOfClient } from '@/lib/goals/queries'
import { PortalGoals } from '@/components/portal/PortalGoals'
import { PortalTour } from '@/components/portal/PortalTour'

export const dynamic = 'force-dynamic'

export default async function ResidentPortal() {
  const residentCode = await requireResidentCookie('/login')
  const { t, locale } = await getRequestTranslator()

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    with: {
      photo: { columns: { updatedAt: true } },
      placements: {
        where: eq(placement.status, 'ACTIVE'),
        with: {
          housingUnit: {
            with: {
              placements: {
                where: eq(placement.status, 'ACTIVE'),
                with: {
                  resident: {
                    columns: {
                      id: true,
                      code: true,
                      displayName: true,
                      socialStyle: true,
                    },
                    with: {
                      photo: { columns: { updatedAt: true } },
                    },
                  },
                },
              },
            },
          },
          checkIns: {
            orderBy: [desc(satisfactionCheckIn.createdAt)],
            limit: 1,
          },
        },
      },
      incidentsReported: {
        orderBy: [desc(incident.date)],
        limit: DISPLAY_LIMITS.portalIncidentPreview,
        columns: {
          id: true,
          type: true,
          description: true,
          date: true,
          resolvedAt: true,
          resolution: true,
        },
      },
      // A resident's own reports live in two tables — conflicts on the ladder,
      // broken things on the maintenance board — but they are one list to them.
      maintenanceRequests: {
        orderBy: [desc(maintenanceRequest.createdAt)],
        limit: DISPLAY_LIMITS.portalIncidentPreview,
        columns: {
          id: true,
          category: true,
          description: true,
          createdAt: true,
          status: true,
          resolution: true,
        },
      },
    },
  })

  if (!resident) {
    redirect('/login')
  }

  const currentPlacement = resident.placements[0]
  const housingUnit = currentPlacement?.housingUnit
  const roommates =
    housingUnit?.placements
      .filter((p) => p.residentId !== resident.id)
      .map((p) => ({ ...p.resident, photoVersion: p.resident.photo?.updatedAt ?? null })) || []
  const lastCheckIn = currentPlacement?.checkIns?.[0]
  // The full set is merged first so the card knows how many there really are.
  // Slicing before counting is what let the preview claim to be the whole list.
  const allReports = mergeResidentReports(resident.incidentsReported, resident.maintenanceRequests)
  const myReports = allReports.slice(0, DISPLAY_LIMITS.portalIncidentPreview)

  const now = new Date()
  const [
    pendingChores,
    highlightedActivities,
    expenseData,
    careSeats,
    upcomingAppointments,
    myMarketplacePosts,
    pendingSurveys,
    upcomingVisits,
    moveIn,
    proposals,
    notices,
    tandemWaiting,
    trialsDue,
  ] = await Promise.all([
    currentPlacement
      ? // My own turns first ("Sie sind dran"), then tasks that need a decision.
        loadPendingChores(resident.id, currentPlacement.housingUnitId)
      : Promise.resolve([]),
    listActivities({
      publishedOnly: true,
      highlightedOnly: true,
      activeOn: now,
      take: DISPLAY_LIMITS.dashboardItems,
    }),
    currentPlacement ? getUnitExpenseData(currentPlacement.housingUnitId) : Promise.resolve(null),
    getCareTeam(resident.id),
    listUpcomingResidentAppointments(resident.id),
    listMyMarketplacePosts(),
    listPendingSurveys(resident.id),
    currentPlacement
      ? upcomingVisitsForUnit(currentPlacement.housingUnitId, now)
      : Promise.resolve([]),
    moveInForResident(resident.id, now),
    pendingProposalCount(resident.id),
    unseenNotices(resident.id),
    tandemWaitingForClient(resident.id, now),
    hasModule('integration') ? trialCheckInsDue(resident.id) : 0,
  ])
  // S4 first-run tour (B14): shown until this resident closes it.
  const [tourDismissed, goals] = await Promise.all([
    db.query.portalTourDismissal.findFirst({
      where: eq(portalTourDismissal.residentId, resident.id),
      columns: { residentId: true },
    }),
    goalsOfClient(resident.id),
  ])
  // First visit: one question, and the places people open most.
  const isNew = goals.length === 0 && !tourDismissed
  const showsTour = !isNew && !tourDismissed

  const myBalance = expenseData?.balances[resident.id] ?? 0

  return (
    // What they want to achieve, then what waits on them, then the shortcuts, then answers
    // to what they asked, then the flat and the people. The order is pinned by
    // `__tests__/home-order.test.ts`. The flat has its own page, and the menu
    // is one tap away, so neither is repeated here.
    <PageShell>
      <header className="flex items-center gap-4">
        <ResidentAvatar resident={resident} photoVersion={resident.photo?.updatedAt} size="lg" />
        <h1 className="page-title min-w-0">
          <span className="block text-base font-normal text-ui-muted">
            {t(isNew ? 'dashboard.welcomeFirst' : 'dashboard.welcome')}
          </span>
          {residentName(resident)}
        </h1>
      </header>

      <div data-guide="home">
        <PortalGoals goals={goals} residentId={resident.id} now={now} t={t} />
      </div>

      <PortalSurveyCard
        t={t}
        surveys={pendingSurveys.map((survey) => ({
          id: survey.id,
          title: surveyTextsForClient(survey, locale).title,
        }))}
      />

      <PortalNewsSheet
        t={t}
        notices={notices}
        tandemWaiting={tandemWaiting}
        trialsDue={trialsDue}
      />

      {hasModule('integration') && proposals > 0 && (
        <div className="sheet">
          <SheetLink
            href="/portal/opportunities"
            leading={
              <span className="icon-container shrink-0" aria-hidden="true">
                <Handshake className="h-5 w-5" />
              </span>
            }
            title={t('opportunities.proposalBadge')}
            detail={t('nav.opportunities')}
            trailing={<span className="chip chip-info">{proposals}</span>}
          />
        </div>
      )}

      {/* Someone is coming to the flat: who, when, why — from the booking itself. */}
      <PortalVisitNoticeCard
        visits={upcomingVisits.map((visit) => ({
          id: visit.id,
          when: formatWindow(visit.from, visit.until, locale),
          who: visit.inspectorName ?? t('housing.inspection.whoUnknown'),
          why: t(`housing.inspection.kind.${visit.kind}`),
        }))}
        labels={{
          title: t('housing.inspection.title'),
          intro: t('housing.inspection.intro'),
          when: t('housing.inspection.when'),
          who: t('housing.inspection.who'),
          why: t('housing.inspection.why'),
          access: t('housing.inspection.access'),
        }}
      />

      {/* The newcomer's part of the move-in checklist (B11). Gone once done. */}
      {moveIn && (
        <PortalMoveInCard
          steps={residentPart(moveIn.entries).map((entry) => ({
            id: entry.id,
            label: t(`housing.moveIn.item.${entry.id}`),
            done: entry.doneAt !== null,
            href: entry.portalHref,
          }))}
          labels={{
            title: t('housing.moveIn.title'),
            intro: t('housing.moveIn.intro'),
            done: t('housing.moveIn.done'),
            open: t('housing.moveIn.open'),
            go: t('housing.moveIn.go'),
          }}
        />
      )}

      {/* Not placed yet, and we do not know how they want to live. */}
      {!isNew && !currentPlacement && !resident.preferencesCompletedAt && (
        <div className="sheet">
          <SheetLink
            href="/portal/preferences"
            leading={
              <span className="icon-container shrink-0" aria-hidden="true">
                <ClipboardCheck className="h-5 w-5" />
              </span>
            }
            title={t('dashboard.onboarding.completePreferences')}
            detail={t('dashboard.onboarding.completePreferencesHint')}
          />
        </div>
      )}

      {pendingChores.length > 0 && <PortalPendingChores chores={pendingChores} />}

      {/* The tour names the same places in full sentences; one or the other,
          and never beside the first question. */}
      {showsTour ? (
        <PortalTour t={t} />
      ) : (
        <PortalQuickActions nothingDue={Boolean(currentPlacement) && pendingChores.length === 0} />
      )}

      <PortalAppointmentsCard
        canRequest
        title={t('care.appointments')}
        empty={t('care.appointmentsEmpty')}
        appointments={upcomingAppointments}
      />

      {/* Replies: the staff answer to a report, a claim on a post. */}
      {allReports.length > 0 && (
        <PortalReportsCard reports={myReports} totalCount={allReports.length} />
      )}
      {hasModule('marketplace') && <PortalMarketplaceCard posts={myMarketplacePosts} />}

      {currentPlacement && (
        <SatisfactionRating
          currentRating={currentPlacement.satisfactionRating}
          lastCheckInDate={lastCheckIn?.createdAt}
        />
      )}

      {currentPlacement && housingUnit && (
        <section aria-labelledby="home-flat">
          <h2 id="home-flat" className="mb-3 text-lg font-semibold text-ui-text">
            {t('nav.apartment')}
          </h2>
          <div className="sheet">
            <SheetLink
              href="/portal/apartment"
              leading={
                <span className="icon-container shrink-0" aria-hidden="true">
                  <Home className="h-5 w-5" />
                </span>
              }
              title={housingUnit.nickname ?? housingUnit.address}
              detail={housingUnit.nickname ? housingUnit.address : undefined}
            />
            {roommates.map((roommate) => (
              <SheetLink
                key={roommate.id}
                href={`/portal/roommates/${roommate.id}`}
                leading={
                  <ResidentAvatar resident={roommate} photoVersion={roommate.photoVersion} />
                }
                title={residentName(roommate)}
                detail={t('home.livesWithYou')}
              />
            ))}
          </div>
        </section>
      )}

      {/* Settled is not news. */}
      {myBalance !== 0 && <PortalExpensesCard myBalance={myBalance} />}

      <PortalTeamSheet seats={careSeats} t={t} />

      {hasModule('integration') && highlightedActivities.length > 0 && (
        <PortalActivitiesCard activities={highlightedActivities} />
      )}
    </PageShell>
  )
}
