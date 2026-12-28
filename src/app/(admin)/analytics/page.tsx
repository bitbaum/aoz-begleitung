import type { Metadata } from 'next'
import { db, placement, satisfactionCheckIn } from '@/lib/db'
import { and, gte, desc } from 'drizzle-orm'
import { Download } from 'lucide-react'

export const metadata: Metadata = { title: 'Statistiken' }
import {
  INCIDENT_TYPE_LABELS,
  END_REASON_LABELS,
  DASHBOARD_LABELS,
  PAGE_TITLES,
  FORM_LABELS,
  getLabel,
} from '@/lib/constants'
import { getDateDaysAgo } from '@/lib/utils'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { SheetLink } from '@/components/ui/Sheet'
import { PeriodSelector } from '@/components/ui/PeriodSelector'
import { SatisfactionChart } from '@/components/analytics/SatisfactionChart'
import { ConflictAnalysisSection } from '@/components/analytics/ConflictAnalysisSection'
import { RecentPlacementsTable } from '@/components/analytics/RecentPlacementsTable'
import { MissionKPISection } from '@/components/analytics/MissionKPISection'
import { AlgorithmAccuracySection } from '@/components/analytics/AlgorithmAccuracySection'
import { VulnerabilitySection } from '@/components/analytics/VulnerabilitySection'
import { housingFigures } from '@/lib/analytics/housing-figures'
import { calculateMissionKPIs } from '@/lib/analytics/mission-kpis'
import { loadJobKpis, loadVolunteeringKpis } from '@/lib/analytics/role-kpi-queries'
import { JOB_KPI_DEFS, VOLUNTEERING_KPI_DEFS } from '@/lib/analytics/role-kpis'
import { RoleKPISection } from '@/components/analytics/RoleKPISection'
import { ROLE_KPI_LABELS } from '@/lib/constants/labels/role-kpis'
import { seatsOfRole } from '@/lib/config/care'
import { calculateAlgorithmAccuracy } from '@/lib/analytics/algorithm-accuracy'
import { getSystemConfig } from '@/lib/actions/config'
import { BRAND } from '@/lib/config/brand'
import { requirePermission } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { residentIdInWorld } from '@/lib/simulation/world'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ days?: string }>
}

export default async function AnalyticsPage({ searchParams }: Props) {
  const currentUser = await requirePermission('dashboard:read')
  // Every role holds dashboard:read, so this page is the pilot-wide health
  // report the whole team is meant to see — aggregate counts, satisfaction
  // trend, conflict hotspots, algorithm accuracy. `RecentPlacementsTable` is
  // not aggregate: it names residents, links straight into their profile, and
  // renders their satisfaction check-in emoji, the exact surface this product
  // already fenced off behind `placements:read` on the dedicated /placements
  // page. Gating only the PAGE and rendering that table unconditionally
  // bypassed that fence for a Jobcoach or Freiwilligenarbeit viewer, who
  // cannot open /placements directly but could read the identical identified
  // data here. Same class of leak /settings had: a boundary that exists one
  // page over is not a boundary on this one.
  const canReadPlacements = hasPermission(currentUser, 'placements:read')
  /**
   * Everything on this page except the per-domain KPIs is housing reporting.
   *
   * The page itself sits on `dashboard:read`, which every staff role holds — so
   * a Jobcoach who cannot open /housing was nevertheless reading occupancy,
   * satisfaction, and conflict hotspots labelled with street addresses.
   * Verified live as the Jobcoach on 2026-09-03. Hiding the /housing link while
   * serving the same facts one page over is not a boundary.
   *
   * The page stays reachable for every role because their OWN KPIs live here
   * now; what they see is narrowed to what their role is for.
   */
  const canReadHousing = hasPermission(currentUser, 'housing:read')
  const params = await searchParams
  const days = Math.min(Math.max(Number(params.days) || 30, 7), 365)
  // Which domain's KPIs this viewer is shown, and over whose caseload.
  //
  // A specialist gets their OWN seat's numbers; someone whose reach is every
  // domain has no single seat, so they see both sets over the whole real
  // population. Housing is deliberately absent here — it already has
  // MissionKPISection, and duplicating it would be a second definition of the
  // same four numbers.
  const viewerSeats = seatsOfRole(currentUser.role)
  const seesAllDomains = currentUser.scope === 'ALL_DOMAINS'
  const kpiStaffId = seesAllDomains ? null : currentUser.id
  const showJobKpis = seesAllDomains || viewerSeats.includes('JOB')
  const showVolunteeringKpis = seesAllDomains || viewerSeats.includes('VOLUNTEERING')

  // Every figure is of the viewer's world only: real staff never see /demo's
  // invented people in their numbers, a persona never real ones.
  const [
    figures,
    recentPlacements,
    missionKPIs,
    algorithmAccuracy,
    systemConfig,
    jobKpis,
    volunteeringKpis,
  ] = await Promise.all([
    canReadHousing ? housingFigures(currentUser, getDateDaysAgo(days), new Date()) : null,
    canReadPlacements
      ? db.query.placement.findMany({
          where: and(
            gte(placement.startDate, getDateDaysAgo(90)),
            residentIdInWorld(currentUser, placement.residentId),
          ),
          columns: {
            id: true,
            startDate: true,
            status: true,
            residentId: true,
            housingUnitId: true,
          },
          with: {
            housingUnit: { columns: { code: true } },
            resident: { columns: { code: true, displayName: true, supportLevel: true } },
            checkIns: {
              columns: { createdAt: true, overallSatisfaction: true },
              orderBy: [desc(satisfactionCheckIn.createdAt)],
              limit: 1,
            },
          },
          orderBy: [desc(placement.startDate)],
          limit: DISPLAY_LIMITS.unitMatches,
        })
      : [],
    // Off-brand, nothing renders these. Gating the JSX alone would still pay
    // for them on every load of the page.
    BRAND.features.pilotMeasurement && canReadHousing ? calculateMissionKPIs(6, currentUser) : null,
    canReadHousing ? calculateAlgorithmAccuracy(currentUser) : null,
    getSystemConfig(),
    showJobKpis ? loadJobKpis({ domain: 'JOB', staffId: kpiStaffId, viewer: currentUser }) : null,
    showVolunteeringKpis
      ? loadVolunteeringKpis({
          domain: 'VOLUNTEERING',
          staffId: kpiStaffId,
          viewer: currentUser,
        })
      : null,
  ])

  const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

  return (
    <PageShell>
      <PageHeader
        title={PAGE_TITLES.analytics}
        description={DASHBOARD_LABELS.analyticsPageSubtitle}
        actions={
          <>
            <PeriodSelector currentDays={days} />
            <a href="/api/export/satisfaction" className="btn-ghost">
              <Download className="h-4 w-4" aria-hidden="true" />
              {FORM_LABELS.export}
            </a>
          </>
        }
      />

      {figures ? (
        <div data-guide="figures">
          <StatStrip>
            <StatCard
              label={DASHBOARD_LABELS.analyticsOccupancyRate}
              value={`${share(figures.occupiedBeds, figures.totalBeds)}%`}
              subtitle={DASHBOARD_LABELS.analyticsBedSubtitle(
                figures.occupiedBeds,
                figures.totalBeds,
              )}
            />
            <StatCard
              label={DASHBOARD_LABELS.analyticsOverdueCheckIns}
              value={figures.overdueCheckIns}
              subtitle={DASHBOARD_LABELS.analyticsActiveSuffix(figures.activePlacements)}
              href="/placements?status=active&overdue=1"
            />
            <StatCard
              label={DASHBOARD_LABELS.analyticsConflictsTitle(days)}
              value={figures.conflicts.total}
              subtitle={DASHBOARD_LABELS.analyticsUnresolved(figures.conflicts.unresolved)}
              href="/incidents?category=INTERPERSONAL"
            />
            <StatCard
              label={DASHBOARD_LABELS.analyticsConflictEnded}
              value={`${share(figures.ended.conflicts, figures.ended.total)}%`}
              subtitle={DASHBOARD_LABELS.analyticsEndingSubtitle(
                figures.ended.conflicts,
                figures.ended.total,
              )}
            />
          </StatStrip>
        </div>
      ) : null}

      {/* Mission KPIs — pilot brands only (@see BrandFeatures.pilotMeasurement),
          and housing readers only. These four ARE the housing numbers; a role
          that may not open /housing has no business reading its occupancy. */}
      {missionKPIs && canReadHousing && (
        <MissionKPISection kpis={missionKPIs} baseline={systemConfig} />
      )}

      {/* Per-domain KPIs. Housing is absent on purpose — MissionKPISection
          above already owns those four numbers, and a second rendering would
          be a second definition of them. */}
      {jobKpis && (
        <RoleKPISection
          title={ROLE_KPI_LABELS.jobTitle}
          defs={JOB_KPI_DEFS}
          values={jobKpis}
          scopeNote={seesAllDomains ? ROLE_KPI_LABELS.scopeAll : ROLE_KPI_LABELS.scopeOwn}
          showLaggingTargets
        />
      )}
      {volunteeringKpis && (
        <RoleKPISection
          title={ROLE_KPI_LABELS.volunteeringTitle}
          defs={VOLUNTEERING_KPI_DEFS}
          values={volunteeringKpis}
          scopeNote={seesAllDomains ? ROLE_KPI_LABELS.scopeAll : ROLE_KPI_LABELS.scopeOwn}
        />
      )}

      {figures && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Satisfaction Chart */}
            <SatisfactionChart
              days={days}
              totalCheckIns={figures.satisfaction.total}
              avgSatisfaction={figures.satisfaction.average}
              satisfactionCounts={figures.satisfaction.counts}
              lowSatisfactionCount={figures.satisfaction.low}
            />

            {/* Conflict Hotspots */}
            <div className="card">
              <h2 className="mb-4 text-lg font-semibold text-ui-text">
                {DASHBOARD_LABELS.analyticsHotspotTitle(days)}
              </h2>
              {figures.conflicts.hotspots.length === 0 ? (
                <p className="text-ui-muted">{DASHBOARD_LABELS.analyticsNoHotspots}</p>
              ) : (
                <div className="-mx-5 -mb-5 divide-y divide-ui-border">
                  {figures.conflicts.hotspots.map(({ unit, count }) => (
                    <SheetLink
                      key={unit.id}
                      href={`/housing/${unit.id}`}
                      title={unit.code}
                      detail={unit.address}
                      trailing={
                        <span className="text-sm tabular-nums text-ui-text">
                          {count} {DASHBOARD_LABELS.analyticsConflictCountLabel}
                        </span>
                      }
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Conflict Types */}
            <div className="card">
              <h2 className="mb-4 text-lg font-semibold text-ui-text">
                {DASHBOARD_LABELS.analyticsConflictTypesTitle(days)}
              </h2>
              {figures.conflicts.types.length === 0 ? (
                <p className="text-ui-muted">{DASHBOARD_LABELS.analyticsNoConflictTypes}</p>
              ) : (
                <div className="space-y-3">
                  {figures.conflicts.types.map(({ key: type, n: count }) => (
                    <div key={type} className="flex items-center gap-4">
                      <div className="flex-1">
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-medium text-ui-text">
                            {getLabel(INCIDENT_TYPE_LABELS, type)}
                          </span>
                          <span className="text-ui-muted">{count}</span>
                        </div>
                        <div className="meter-lg">
                          <div
                            className="meter-fill"
                            style={{
                              width: `${(count / figures.conflicts.total) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Placement End Reasons */}
            <div className="card">
              <h2 className="mb-4 text-lg font-semibold text-ui-text">
                {DASHBOARD_LABELS.analyticsEndReasonsTitle}
              </h2>
              {figures.ended.total === 0 ? (
                <p className="text-ui-muted">{DASHBOARD_LABELS.analyticsNoEndedPlacements}</p>
              ) : (
                <div className="space-y-3">
                  {figures.ended.reasons.map(({ key: reason, n: count }) => (
                    <div key={reason} className="flex items-center gap-4">
                      <div className="flex-1">
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-medium text-ui-text">
                            {getLabel(END_REASON_LABELS, reason)}
                          </span>
                          <span className="text-ui-muted">
                            {count} ({share(count, figures.ended.total)}%)
                          </span>
                        </div>
                        <div className="meter-lg">
                          <div
                            className="meter-fill"
                            style={{
                              width: `${(count / figures.ended.total) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Conflict Analysis Section */}
          {figures.ended.conflicts > 0 && (
            <ConflictAnalysisSection
              conflictsByGap={figures.ended.gaps}
              conflictPlacementsCount={figures.ended.explained}
              predictableCount={figures.ended.predictable}
              unpredictableCount={figures.ended.unpredictable}
              lowScoreCount={figures.ended.lowScore}
            />
          )}

          {/* Algorithm Accuracy */}
          {algorithmAccuracy && <AlgorithmAccuracySection report={algorithmAccuracy} />}

          {/* Besonderer Unterbringungsbedarf — aggregate only, no one is named, so
          it sits at the page's own `dashboard:read` like the other summaries.
          @see lib/vulnerability/ for why this is derived and never stored. */}
          <VulnerabilitySection summary={figures.vulnerability} />
        </>
      )}

      {/* Recent Placements — identified resident + satisfaction data, so this
          follows the same boundary as /placements rather than dashboard:read. */}
      {canReadPlacements && <RecentPlacementsTable placements={recentPlacements} />}
    </PageShell>
  )
}
