import { BRAND } from '@/lib/config/brand'
import { ChevronLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { BoardSwitcher } from '@/components/ui/BoardSwitcher'
import { DOSSIER_TABS, DOSSIER_TAB_LABELS, resolveDossierTab } from '@/lib/config/dossier'
import { deskFor } from '@/lib/config/roles'
import type { HousingUnit, Resident } from '@/lib/db'
import {
  db,
  resident as residentTable,
  placement,
  placementSpot,
  incident,
  learningRecord,
  compatibilityAssessment,
  housingUnit,
} from '@/lib/db'
import { eq, ne, and, inArray, notInArray, desc, asc } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getEligibleSpotTypes } from '@/lib/config/placement-spots'
import {
  PlacementActions,
  SatisfactionHistory,
  ResidentProfileSidebar,
  ResidentIncidents,
  CompatibleMatchesCard,
  TopCompatibilitiesCard,
  PlacementHistoryCard,
  LearningRecordsCard,
  CareTeamCard,
  CareWorkspace,
  ResidentDocumentsCard,
} from '@/components/residents'
import type { UnitCompatibilityData } from '@/components/residents/TransferRecommendations'
import { calculateCompatibility } from '@/lib/compatibility/scoring'
import { toResidentProfile } from '@/lib/compatibility/convert'
import { calculateApartmentProfile, calculateApartmentFit } from '@/lib/compatibility/aggregate'
import {
  AGE_RANGE_LABELS,
  GENDER_LABELS,
  FAMILY_STATUS_LABELS,
  RESIDENT_STATUS_LABELS,
  RESIDENT_DETAIL_LABELS,
  getLabel,
} from '@/lib/constants'
import { getEntityAuditLog } from '@/lib/audit'
import { clientFactsForDossier } from '@/lib/client-facts/dossier'
import { factSeatsForClient } from '@/lib/client-facts/access'
import { ClientFactsCard } from '@/components/residents/ClientFactsCard'
import { RecommendActivityCard } from '@/components/residents/RecommendActivityCard'
import { CareerPanel } from '@/components/residents/CareerPanel'
import { AuditTrail } from '@/components/admin/AuditTrail'
import { ClaimLinkButton } from '@/components/admin/ClaimLinkButton'
import { inViewerWorld, residentWorldFilter, unitWorldFilter } from '@/lib/simulation/world'
import { linksOf } from '@/lib/housing-ops/resident-links'
import { isUnfinishedMove } from '@/lib/housing-ops/unfinished-moves'
import { UNFINISHED_MOVE_LABELS } from '@/lib/constants/labels/housing-ops'
import { ResidentAccessCard } from '@/components/residents/ResidentAccessCard'
import { accessStates } from '@/lib/auth/claim-invites'
import { ResidentGoals } from '@/components/residents/ResidentGoals'
import { ResidentLinksCard } from '@/components/residents/ResidentLinksCard'
import { getStatusBadgeClass, getScoreLabel, getScoreColorClass, formatDate } from '@/lib/utils'
import { QUERY_LIMITS } from '@/lib/config/thresholds'
import { RESIDENT_NAME_SELECT, residentInitials, residentName } from '@/lib/utils/resident-name'
import { getCurrentUser, hasPermission } from '@/lib/auth'
import {
  getCareTeam,
  listAssignableStaff,
  listCareAttributes,
  listResidentAppointments,
} from '@/lib/actions/care'
import { CARE_LABELS, STAFF_ROLE_CARE_DOMAIN, writableCareDomains } from '@/lib/config/care'
import { deskHref, deskOfSeat, readableDesks } from '@/lib/config/message-desks'
import { MESSAGES_LABELS } from '@/lib/constants/labels'
import { listResidentDocuments } from '@/lib/actions/documents'
import { listApplicationsForResident, openPlacesFor } from '@/lib/data/opportunities'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { ResidentThreadsCard } from '@/components/opportunities/ResidentThreadsCard'
import { suggestionsFor } from '@/lib/prepared/load'
import { answerableOpportunityKinds } from '@/lib/inbox/waiting'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.id, id),
    columns: { code: true, displayName: true },
  })
  return { title: resident ? residentName(resident) : BRAND.clientTerm }
}

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ action?: string; tab?: string; termin?: string }>
}

export default async function ResidentDetailPage({ params, searchParams }: Props) {
  const { id } = await params
  const query = await searchParams

  const staff = await getCurrentUser()
  const canReadHousing = staff ? hasPermission(staff, 'housing:read') : false
  const canWriteResidents = staff ? hasPermission(staff, 'residents:write') : false
  const canWritePlacements = staff ? hasPermission(staff, 'placements:write') : false
  const canReadPlacements = staff ? hasPermission(staff, 'placements:read') : false
  const canWriteIncidents = staff ? hasPermission(staff, 'incidents:write') : false
  const canWriteLearning = staff ? hasPermission(staff, 'learning:write') : false
  const canReadDocuments = staff ? hasPermission(staff, 'documents:read') : false
  const canReadCareer = staff ? hasPermission(staff, 'career:read') : false
  const canWriteDocuments = staff ? hasPermission(staff, 'documents:write') : false
  const canReadOpportunities = staff ? hasPermission(staff, 'opportunities:read') : false
  // «Platz vorschlagen» — the same verb as «Person zuordnen» on a listing.
  const canWriteOpportunities = staff ? hasPermission(staff, 'opportunities:write') : false

  // resident and availableUnits are independent — fetch in parallel
  const [
    resident,
    availableUnits,
    careSeats,
    assignableStaff,
    careAttributes,
    careAppointments,
    documents,
    opportunityThreads,
    residentHistory,
    clientFacts,
    proposablePlaces,
  ] = await Promise.all([
    db.query.resident.findFirst({
      where: eq(residentTable.id, id),
      with: {
        placements: {
          with: {
            housingUnit: true,
            spot: true,
          },
          orderBy: [desc(placement.startDate)],
        },
        learningRecords: {
          orderBy: [desc(learningRecord.updatedAt)],
          with: {
            recordedByUser: { columns: { role: true } },
            fromApplication: { columns: { id: true } },
          },
        },
        incidentsAsSubject: {
          with: {
            housingUnit: true,
          },
          orderBy: [desc(incident.date)],
          limit: QUERY_LIMITS.residentHistory,
        },
        incidentsReported: {
          with: {
            housingUnit: true,
          },
          orderBy: [desc(incident.date)],
          limit: QUERY_LIMITS.residentHistory,
        },
        assessments: {
          with: {
            comparedWith: true,
          },
          orderBy: [desc(compatibilityAssessment.overallScore)],
          limit: 5,
        },
      },
    }),
    // Available units for placement/transfer actions
    canWritePlacements
      ? db.query.housingUnit.findMany({
          where: and(inArray(housingUnit.status, ['AVAILABLE', 'FULL']), unitWorldFilter(staff)),
          with: {
            spots: {
              where: and(
                eq(placementSpot.status, 'AVAILABLE'),
                ne(placementSpot.type, 'ROOM'), // Only assignable spots
              ),
              orderBy: [asc(placementSpot.code)],
            },
            placements: {
              where: eq(placement.status, 'ACTIVE'),
              with: { resident: true },
            },
          },
          orderBy: [asc(housingUnit.code)],
        })
      : Promise.resolve([]),
    getCareTeam(id),
    listAssignableStaff(),
    listCareAttributes(id),
    listResidentAppointments(id),
    // Only fetched when the viewer may see them — the list is cheap, but
    // "fetch then hide" is how a payload leaks what the markup conceals.
    canReadDocuments ? listResidentDocuments(id) : Promise.resolve([]),
    // Same rule as documents: fetched only for a viewer who may see them.
    canReadOpportunities ? listApplicationsForResident(id, staff ?? {}) : Promise.resolve([]),
    // RESIDENT entries only. The client-fact tables log under their own entity
    // names, so this cannot reveal that an insurance entry exists to a viewer
    // who may not read that kind.
    getEntityAuditLog('RESIDENT', id),
    // The client's own admin facts, narrowed by the SAME per-kind rule the
    // approval queue uses. A kind this viewer may not read is a query never
    // issued — the seats are fetched first because the policy takes them as
    // data rather than going to the database itself.
    staff
      ? factSeatsForClient({ userId: staff.id, role: staff.role }, id).then((seats) =>
          clientFactsForDossier(id, { scope: staff.scope, seatsForClient: seats }),
        )
      : Promise.resolve(null),
    // Places this viewer could propose: published, on their half of the
    // domain (the same kinds their Eingang answers), not yet attached.
    staff && canWriteOpportunities
      ? openPlacesFor(id, answerableOpportunityKinds(staff), staff)
      : Promise.resolve(null),
  ])

  // Another world's file does not exist for this viewer. @see lib/simulation/world.ts
  if (!resident || !inViewerWorld(staff, resident)) {
    notFound()
  }

  const suggestedPlaces =
    staff && proposablePlaces?.length ? await suggestionsFor(staff, id, proposablePlaces) : []

  const currentPlacement = resident.placements.find((p) => p.status === 'ACTIVE')
  const pastPlacements = resident.placements.filter((p) => p.status !== 'ACTIVE')
  // Moved out and never moved in: the place button finishes the move instead.
  const unfinishedMove = isUnfinishedMove(resident.status, resident.placements)

  // «Lebt / zieht zusammen mit» — both pages show the link; same world only.
  const [residentLinks, linkOptions, accessOf] = await Promise.all([
    staff ? linksOf(staff, resident.id) : Promise.resolve([]),
    staff && canWriteResidents
      ? db.query.resident.findMany({
          where: and(
            ne(residentTable.id, resident.id),
            ne(residentTable.status, 'EXITED'),
            residentWorldFilter(staff),
          ),
          columns: RESIDENT_NAME_SELECT,
          orderBy: [asc(residentTable.displayName), asc(residentTable.code)],
        })
      : Promise.resolve([]),
    accessStates('resident', [resident.id]),
  ])
  const hasAccess = accessOf(resident.id).claimed
  const linkedIds = new Set(residentLinks.map((link) => link.other.id))

  // The check-in prefetch that used to live here fed only the always-on
  // satisfaction widget. With capture moved into closing an appointment, it
  // was a database round-trip on every client page whose result nothing read.
  // SatisfactionHistory below loads its own.

  // For unplaced residents: calculate compatible matches
  let compatibleUnits: { unit: HousingUnit; fitScore: number; residents: number }[] = []
  let compatibleResidents: { resident: Resident; score: number }[] = []

  // For placed residents: full compatibility data for transfer recommendations
  let unitCompatibility: Record<string, UnitCompatibilityData> = {}

  // Create resident profile for matching calculations
  const residentProfile = toResidentProfile(resident)

  if (currentPlacement) {
    // Calculate full compatibility data for all available units (for transfer recommendations)
    // This includes: apartment fit score, pairwise compatibility with each resident
    for (const unit of availableUnits) {
      if (unit.id === currentPlacement.housingUnitId) continue // Skip current unit
      if (unit.spots.length === 0) continue // No available spots

      const currentResidentProfiles = unit.placements.map((p) => ({
        profile: toResidentProfile(p.resident),
        resident: p.resident,
      }))

      // Calculate apartment-level fit
      const apartmentProfile = calculateApartmentProfile(
        currentResidentProfiles.map((r) => r.profile),
      )
      const fit = calculateApartmentFit(residentProfile, apartmentProfile)

      // Calculate pairwise compatibility with each resident in the unit
      const residentsWithCompatibility = currentResidentProfiles.map(
        ({ profile, resident: otherResident }) => {
          const pairwise = calculateCompatibility(residentProfile, profile)
          // Extract key factors from the pairwise assessment
          const keyFactors: string[] = []
          // An unknown dimension (null) says nothing either way.
          const { lifestyle, social, practical } = pairwise
          if (lifestyle !== null && lifestyle >= 70)
            keyFactors.push(RESIDENT_DETAIL_LABELS.lifestyleSimilar)
          else if (lifestyle !== null && lifestyle < 40)
            keyFactors.push(RESIDENT_DETAIL_LABELS.lifestyleDifferent)
          if (social !== null && social >= 70) keyFactors.push(RESIDENT_DETAIL_LABELS.socialGood)
          else if (social !== null && social < 40)
            keyFactors.push(RESIDENT_DETAIL_LABELS.socialDifferent)
          if (practical !== null && practical >= 70)
            keyFactors.push(RESIDENT_DETAIL_LABELS.practicalCompat)
          if (pairwise.known < pairwise.total)
            keyFactors.push(`${pairwise.known} von ${pairwise.total} Faktoren bekannt`)
          // Add strengths if any
          if (pairwise.strengths.length > 0) {
            keyFactors.push(...pairwise.strengths.slice(0, 2))
          }

          return {
            id: otherResident.id,
            code: otherResident.code,
            displayName: otherResident.displayName,
            compatibilityScore: pairwise.overall === null ? null : Math.round(pairwise.overall),
            keyFactors: keyFactors.slice(0, 3), // Limit to 3 factors
          }
        },
      )

      unitCompatibility[unit.id] = {
        fitScore: fit.fitScore,
        strengths: fit.strengths,
        concerns: fit.warnings,
        residents: residentsWithCompatibility,
      }
    }
  }

  if (!currentPlacement && canWritePlacements) {
    // Both queries depend only on resident.id — fetch in parallel
    const [unitsWithResidents, otherUnplaced] = await Promise.all([
      db.query.housingUnit.findMany({
        where: and(inArray(housingUnit.status, ['AVAILABLE', 'FULL']), unitWorldFilter(staff)),
        with: {
          placements: {
            where: eq(placement.status, 'ACTIVE'),
            with: { resident: true },
          },
          spots: { where: eq(placementSpot.status, 'AVAILABLE') },
        },
      }),
      db.query.resident.findMany({
        // `placements: { none: { status: ACTIVE } }` — no active placement,
        // expressed as a NOT IN subquery.
        where: and(
          ne(residentTable.id, resident.id),
          eq(residentTable.status, 'ACTIVE'),
          residentWorldFilter(staff),
          notInArray(
            residentTable.id,
            db
              .select({ residentId: placement.residentId })
              .from(placement)
              .where(eq(placement.status, 'ACTIVE')),
          ),
        ),
      }),
    ])

    // Calculate fit for each unit
    compatibleUnits = unitsWithResidents
      .filter((u) => u.spots.length > 0) // Has available spots
      .map((unit) => {
        const currentResidents = unit.placements.map((p) => toResidentProfile(p.resident))
        const apartmentProfile = calculateApartmentProfile(currentResidents)
        const fit = calculateApartmentFit(residentProfile, apartmentProfile)
        return { unit, fitScore: fit.fitScore, residents: currentResidents.length }
      })
      .sort((a, b) => b.fitScore - a.fitScore)
      .slice(0, 3)

    // Calculate pairwise compatibility
    compatibleResidents = otherUnplaced
      .map((other) => {
        const otherProfile = toResidentProfile(other)
        const compat = calculateCompatibility(residentProfile, otherProfile)
        return { resident: other, score: compat.overall }
      })
      // Nobody is ranked on facts nobody knows: unscored pairs are left out.
      .filter((c): c is typeof c & { score: number } => c.score !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
  }

  // Sections with nothing this viewer may see are not offered at all.
  const visibleDossierTabs = DOSSIER_TABS.filter(
    // `clientFacts` is an object for every signed-in viewer; `anyVisible` is
    // whether they may read any kind at all. Checking the object offered
    // Liegenschaften an "Unterlagen" tab with nothing it may open.
    (id) => id !== 'documents' || canReadDocuments || Boolean(clientFacts?.anyVisible),
  )
  const ownDomains = staff ? writableCareDomains(staff) : []
  const ownSeat = staff ? STAFF_ROLE_CARE_DOMAIN[staff.role] : undefined
  const desks = staff ? readableDesks(staff) : []
  const messageDesk =
    ownSeat && desks.includes(deskOfSeat(ownSeat)) ? deskOfSeat(ownSeat) : desks[0]
  const dossierTab = resolveDossierTab({
    tab: query.tab,
    action: query.action,
    role: staff?.role ?? 'BETREUUNG',
    visible: visibleDossierTabs,
  })

  return (
    <div>
      <header className="mb-6">
        <Link
          href="/residents"
          className="-ml-1 mb-1 inline-flex min-h-[44px] items-center gap-1 pl-1 pr-2 text-sm text-ui-muted transition-colors hover:text-ui-text"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {RESIDENT_DETAIL_LABELS.breadcrumb}
        </Link>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="avatar-lg shrink-0 font-semibold">{residentInitials(resident)}</div>
            <div className="min-w-0">
              <h1 className="page-title">{residentName(resident)}</h1>
              <p className="text-sm text-ui-muted">
                {/* Only what is known: a new file starts without any of it. */}
                {[
                  resident.ageRange && getLabel(AGE_RANGE_LABELS, resident.ageRange),
                  resident.gender && getLabel(GENDER_LABELS, resident.gender),
                  resident.familyStatus && getLabel(FAMILY_STATUS_LABELS, resident.familyStatus),
                ]
                  .filter(Boolean)
                  .map((fact) => `${fact} · `)
                  .join('')}
                {/* Read out loud when someone signs in. resident-code-intentional */}
                <span className="whitespace-nowrap">{resident.code}</span>
              </p>
              {resident.status !== 'ACTIVE' && resident.status !== 'PLACED' && (
                <span className={`badge mt-1.5 ${getStatusBadgeClass(resident.status)}`}>
                  {getLabel(RESIDENT_STATUS_LABELS, resident.status)}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            {/* What everyone who accompanies a person does most: write, meet. */}
            {messageDesk && (
              <Link href={deskHref(resident.id, messageDesk)} className="btn-outline">
                {MESSAGES_LABELS.write}
              </Link>
            )}
            {ownDomains.length > 0 && (
              <Link
                href={`/residents/${resident.id}?tab=overview&termin=neu#termine`}
                className="btn-outline"
              >
                {CARE_LABELS.newAppointment}
              </Link>
            )}
            {/* This page already computed the permission flags; these three
              header buttons were the ones still ignoring them, so a Jobcoach
              was offered Verlegen / Bearbeiten / Platzieren and got a generic
              crash on click. */}
            {canWritePlacements && currentPlacement && (
              <Link
                href={`/residents/${resident.id}?tab=housing&action=transfer#placement-actions`}
                className="btn-primary"
              >
                {RESIDENT_DETAIL_LABELS.transferBtn}
              </Link>
            )}
            {canWriteResidents && (
              <Link href={`/residents/${resident.id}/edit`} className="btn-outline">
                {RESIDENT_DETAIL_LABELS.editBtn}
              </Link>
            )}
            {/* The only way a real client takes over this profile since login
              codes were retired: a personal, single-use link. Not for a
              simulated profile — nobody is behind it. */}
            {canWriteResidents && !resident.isSimulated && !hasAccess && (
              <ClaimLinkButton residentId={resident.id} name={residentName(resident)} />
            )}
            {canWritePlacements && !currentPlacement && unfinishedMove && (
              <Link
                href={`/transfer-requests/complete?resident=${resident.id}`}
                className="btn-primary"
              >
                {UNFINISHED_MOVE_LABELS.finish}
              </Link>
            )}
            {canWritePlacements && !currentPlacement && !unfinishedMove && (
              <Link href={`/matching?resident=${resident.id}`} className="btn-primary">
                {RESIDENT_DETAIL_LABELS.placeBtn}
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: Profile details */}
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {staff && (
            <div data-guide="goals">
              <ResidentGoals residentId={resident.id} viewer={staff} />
            </div>
          )}
          {/* The dossier in sections — the person first, then the places they
              could go, their roof, living together, their papers. It was one
              column of ten cards in the order they were added.
              @see lib/config/dossier.ts */}
          <BoardSwitcher
            label={RESIDENT_DETAIL_LABELS.sectionsLabel}
            current={dossierTab}
            items={visibleDossierTabs.map((id) => ({
              id,
              label: DOSSIER_TAB_LABELS[id],
              href: `/residents/${resident.id}?tab=${id}`,
            }))}
          />

          {dossierTab === 'overview' && (
            <>
              {/* Where the person lives is a fact every role needs on
                  arrival; the placement's detail and actions stay in Wohnen. */}
              <div className="card flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="eyebrow">{RESIDENT_DETAIL_LABELS.livesIn}</p>
                  {currentPlacement ? (
                    <p className="text-sm text-ui-text">
                      {canReadHousing ? (
                        <Link
                          href={`/housing/${currentPlacement.housingUnitId}`}
                          className="inline-flex min-h-[44px] items-center font-medium hover:text-action"
                        >
                          {currentPlacement.housingUnit.code}
                        </Link>
                      ) : (
                        <span className="font-medium">{currentPlacement.housingUnit.code}</span>
                      )}{' '}
                      <span className="text-ui-muted">
                        · {currentPlacement.housingUnit.address} · {RESIDENT_DETAIL_LABELS.since}
                        {formatDate(currentPlacement.startDate)}
                      </span>
                    </p>
                  ) : (
                    <p className="text-sm text-ui-muted">{RESIDENT_DETAIL_LABELS.notPlaced}</p>
                  )}
                </div>
                {visibleDossierTabs.includes('housing') && (
                  <Link
                    href={`/residents/${resident.id}?tab=housing`}
                    className="btn-ghost shrink-0"
                  >
                    {RESIDENT_DETAIL_LABELS.toHousingSection}
                  </Link>
                )}
              </div>

              {canWriteResidents && (
                <ResidentAccessCard
                  residentId={resident.id}
                  name={residentName(resident)}
                  claimed={hasAccess}
                  simulated={resident.isSimulated}
                  exited={resident.status === 'EXITED'}
                  housed={currentPlacement !== undefined}
                />
              )}

              <ResidentLinksCard
                residentId={resident.id}
                links={residentLinks.map((link) => ({
                  linkId: link.linkId,
                  kind: link.kind,
                  otherId: link.other.id,
                  otherName: link.other.name,
                  unitCode: link.unitCode,
                }))}
                options={linkOptions
                  .filter((option) => !linkedIds.has(option.id))
                  .map((option) => ({ id: option.id, name: residentName(option) }))}
                canWrite={canWriteResidents}
              />

              <CareTeamCard
                residentId={resident.id}
                seats={careSeats}
                staffOptions={assignableStaff}
                canWrite={false}
                writableDomains={ownDomains}
                title="Betreuungsteam"
                empty="Noch niemand zugewiesen."
              />

              <CareWorkspace
                residentId={resident.id}
                interpreterNeed={resident.interpreterNeed ?? 'NONE'}
                attributes={careAttributes}
                appointments={careAppointments}
                writableDomains={ownDomains}
                addingTo={query.termin === 'neu' ? (ownSeat ?? ownDomains[0]) : undefined}
              />

              {/*
            Who changed this record, and when.
            `getEntityAuditLog` was written for exactly this and had no caller
            anywhere in the product — 120 write sites, and the only way to read
            any of it was the system-wide /audit page, which answers a
            different question. This one is the day-to-day one: "who edited
            this client, and why".
            Scoped to RESIDENT entries, so nothing here can reveal that a
            client-fact entry exists to somebody who may not read that kind.
          */}
              <details className="card">
                <summary className="min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center text-sm font-medium text-action">
                  {RESIDENT_DETAIL_LABELS.changeHistory}
                </summary>
                <p className="mt-1 text-xs text-ui-muted">
                  {RESIDENT_DETAIL_LABELS.changeHistoryHint}
                </p>
                <div className="mt-3">
                  <AuditTrail entries={residentHistory} showEntity={false} />
                </div>
              </details>
            </>
          )}

          {dossierTab === 'integration' && (
            <>
              {/* Directly above the evidence, because that is where the evidence
              comes from: a thread reaching STARTED mints the LearningRecord
              below it. @see lib/opportunities/pipeline.ts */}
              {canReadOpportunities && (
                <div data-guide="places">
                  <ResidentThreadsCard
                    threads={opportunityThreads}
                    propose={
                      // Only somebody still in care is put forward for a place.
                      proposablePlaces &&
                      (IN_CARE_RESIDENT_STATUSES as readonly string[]).includes(resident.status)
                        ? {
                            residentId: resident.id,
                            places: proposablePlaces,
                            suggested: suggestedPlaces,
                          }
                        : null
                    }
                  />
                </div>
              )}

              <LearningRecordsCard
                residentId={resident.id}
                records={resident.learningRecords}
                canWrite={canWriteLearning}
              />

              {/* What the client wrote about their own goals and work, under
                  their consent. Checks its own access. @see lib/career/access.ts */}
              {staff && canReadCareer && <CareerPanel residentId={resident.id} viewer={staff} />}

              {/* F4: point the client to an activity — «Empfohlen von <Name>» in their agenda. */}
              {staff && hasPermission(staff, 'activities:read') && (
                <RecommendActivityCard residentId={resident.id} />
              )}
            </>
          )}

          {dossierTab === 'housing' && (
            <>
              {/* Current Placement */}
              <div className="card">
                <h2 className="text-lg font-semibold text-ui-text mb-4">
                  {RESIDENT_DETAIL_LABELS.currentPlacementTitle}
                </h2>
                {currentPlacement ? (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 bg-ui-subtle rounded-lg">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="min-w-0">
                          {canReadHousing ? (
                            <Link
                              href={`/housing/${currentPlacement.housingUnitId}`}
                              className="inline-flex items-center py-2 -my-2 font-medium text-ui-text hover:text-action"
                            >
                              {currentPlacement.housingUnit.code}
                            </Link>
                          ) : (
                            <span className="inline-flex items-center py-2 -my-2 font-medium text-ui-text">
                              {currentPlacement.housingUnit.code}
                            </span>
                          )}
                          <p className="text-sm text-ui-muted">
                            {currentPlacement.housingUnit.address}
                          </p>
                          {currentPlacement.spot && (
                            <p className="text-sm text-ui-muted">
                              {currentPlacement.spot.label || currentPlacement.spot.code}
                            </p>
                          )}
                          <p className="text-sm text-ui-muted">
                            {RESIDENT_DETAIL_LABELS.since}
                            {formatDate(currentPlacement.startDate)}
                          </p>
                        </div>
                      </div>
                      {currentPlacement.compatibilityScore && (
                        <div className="text-left sm:text-right shrink-0">
                          <p className="text-sm text-ui-muted">
                            {RESIDENT_DETAIL_LABELS.compatibility}
                          </p>
                          <p
                            className={`text-lg font-semibold ${getScoreColorClass(
                              currentPlacement.compatibilityScore,
                            )}`}
                          >
                            {Math.round(currentPlacement.compatibilityScore)}% -{' '}
                            {getScoreLabel(currentPlacement.compatibilityScore)}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* The score without the reasoning is the black box this
                    product's first principles forbid: "decisions must be
                    explainable". The argument was composed by
                    `buildPlacementRationale` and written to `placementNotes`
                    on every placement since that code existed, and no
                    component ever read the column. Collapsed, because it is
                    the answer to "why?" rather than something to read daily. */}
                    {currentPlacement.placementNotes && (
                      <details className="mt-4 border-t border-ui-border pt-4">
                        <summary className="min-h-[44px] cursor-pointer text-sm font-medium text-action list-none [&::-webkit-details-marker]:hidden flex items-center">
                          {RESIDENT_DETAIL_LABELS.placementRationale}
                        </summary>
                        <p className="mt-2 text-xs text-ui-muted">
                          {RESIDENT_DETAIL_LABELS.placementRationaleHint}
                        </p>
                        <p className="mt-2 whitespace-pre-line text-sm text-ui-text">
                          {currentPlacement.placementNotes}
                        </p>
                      </details>
                    )}

                    {/* A satisfaction scale used to sit here permanently, so a
                    caseworker could record how someone felt without having
                    spoken to them. Recording it now belongs to closing an
                    appointment (see CareWorkspace); reading the history stays
                    here, in SatisfactionHistory below. */}

                    {/* Actions Section - Client Component */}
                    <PlacementActions
                      placementId={currentPlacement.id}
                      residentId={resident.id}
                      currentUnitId={currentPlacement.housingUnitId}
                      hasMedicalDocumentation={resident.hasMedicalDocumentation}
                      availableUnits={availableUnits.map((u) => ({
                        id: u.id,
                        code: u.code,
                        address: u.address,
                        spots: u.spots.map((s) => ({
                          id: s.id,
                          code: s.code,
                          type: s.type,
                          label: s.label,
                        })),
                      }))}
                      eligibleSpotTypes={getEligibleSpotTypes(
                        resident.hasMedicalDocumentation,
                        resident.medicalDocType,
                      )}
                      unitCompatibility={unitCompatibility}
                      recentIncidents={resident.incidentsAsSubject.map((i) => ({
                        id: i.id,
                        date: i.date,
                        type: i.type,
                        description: i.description,
                      }))}
                      initialCompatibilityScore={currentPlacement.compatibilityScore}
                      initialAction={
                        query.action === 'transfer'
                          ? 'transfer'
                          : query.action === 'end'
                            ? 'end'
                            : undefined
                      }
                      canWriteCheckIn={
                        canWriteResidents && (!staff || deskFor(staff.role).checkInChip)
                      }
                      canWritePlacement={canWritePlacements}
                    />
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-ui-muted mb-4">{RESIDENT_DETAIL_LABELS.notPlaced}</p>
                    {canWritePlacements && (
                      <Link href={`/matching?resident=${resident.id}`} className="btn-primary">
                        {RESIDENT_DETAIL_LABELS.findUnit}
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {/* Compatible Matches for Unplaced Residents */}
              {!currentPlacement && canWritePlacements && (
                <CompatibleMatchesCard
                  residentId={resident.id}
                  compatibleUnits={compatibleUnits}
                  compatibleResidents={compatibleResidents}
                />
              )}

              {/* Satisfaction Check-ins History — `placements:read`, the same
              boundary /placements and /analytics use for this data.

              This was ungated, so EVERY staff role saw a client's full
              wellbeing history just by opening their page. Verified in
              production on 2026-08-31: a Jobcoach — who holds neither
              `placements:read` nor `incidents:read` — got "Zufriedenheits-
              Check-ins" on any client he opened.

              That is the complaint this whole refactor started from: staff
              seeing the smiley scale as though it were a property of the
              client rather than of an appointment they conducted. Moving
              CAPTURE into closing an appointment (see the note above, and
              CareWorkspace) fixed half of it and left READING open.

              A role without `placements:read` is not cut off from a person in
              trouble: a check-in of 1 or 2 already raises a WELLBEING incident
              (api/portal/satisfaction), and incidents have their own
              permission. The signal that needs to travel still travels; what
              stops is browsing someone's mood history with no reason to. */}
              {currentPlacement && canReadPlacements && (
                <SatisfactionHistory placementId={currentPlacement.id} />
              )}

              {/* Compatibility with current roommates */}
              <TopCompatibilitiesCard assessments={resident.assessments} />

              {/* Placement History */}
              <PlacementHistoryCard placements={pastPlacements} />
            </>
          )}

          {dossierTab === 'living' && (
            <>
              {/* Incidents */}
              <ResidentIncidents
                incidentsAsSubject={resident.incidentsAsSubject}
                incidentsReportedCount={resident.incidentsReported.length}
                currentPlacement={
                  currentPlacement
                    ? { id: currentPlacement.id, housingUnitId: currentPlacement.housingUnitId }
                    : null
                }
                residentId={resident.id}
                canWriteIncidents={canWriteIncidents}
              />
            </>
          )}

          {dossierTab === 'documents' && (
            <>
              {canReadDocuments && (
                <ResidentDocumentsCard
                  residentId={resident.id}
                  documents={documents}
                  canWrite={canWriteDocuments}
                />
              )}

              {clientFacts && <ClientFactsCard facts={clientFacts} />}
            </>
          )}
        </div>

        {/* Right column: Profile attributes */}
        <ResidentProfileSidebar resident={resident} />
      </div>
    </div>
  )
}
