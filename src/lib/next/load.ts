/**
 * The queues of one colleague's desk, loaded once per request.
 *
 * The start page shows them, `stepsFrom` turns them into the one list of next
 * steps, and /api/next asks for that list on every other page. A queue the desk
 * does not hold is never queried (config/dashboard.ts decides).
 */
import { cache } from 'react'
import { and, asc, desc, eq, gte, inArray, isNull, lt, or } from 'drizzle-orm'
import {
  careAssignment,
  conflictAgreement,
  db,
  incident,
  maintenanceRequest,
  placement,
  resident,
  satisfactionCheckIn,
  staffStepLater,
  transferRequest,
} from '@/lib/db'
import { getIncidentsNeedingFollowUp } from '@/lib/actions/incidents'
import {
  EMPTY_PLACEHOLDER_SCOPE,
  loadPlaceholderScope,
  servedRows,
} from '@/lib/analytics/real-data'
import { getCurrentUser } from '@/lib/auth'
import { CONTRACTOR_ROLE, hasAllDomainReach, type StaffCapabilities } from '@/lib/auth/role-policy'
import { careersForCaseload } from '@/lib/career/caseload'
import { ownSeat } from '@/lib/client-facts/access'
import { mayReadFact } from '@/lib/client-facts/policy'
import { pendingFactQueue } from '@/lib/client-facts/queue'
import { expiringFacts } from '@/lib/client-facts/renewals'
import { STAFF_ROLE_CARE_DOMAIN } from '@/lib/config/care'
import { getCheckInInterval, VERY_OVERDUE_THRESHOLD_DAYS } from '@/lib/config/checkin-intervals'
import { sectionVisible, type DashboardSection } from '@/lib/config/dashboard'
import { GOALS } from '@/lib/config/goals'
import { deskHref } from '@/lib/config/message-desks'
import { boardOpportunityKinds } from '@/lib/config/opportunities'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { caseloadQueueFor, deskFor } from '@/lib/config/roles'
import {
  DISPLAY_LIMITS,
  INCIDENT_SEVERITY_WEIGHTS,
  PROBLEM_DETECTION,
} from '@/lib/config/thresholds'
import { getProposalsAwaitingStaff } from '@/lib/governance/queries'
import { listUnfinishedMoves } from '@/lib/housing-ops/queries'
import { createTranslator } from '@/lib/i18n'
import { loadTeamTasks } from '@/lib/inbox/team-tasks'
import { waitingApplications } from '@/lib/inbox/waiting'
import { buildJobQueue, isAwaitingAnswer } from '@/lib/jobcoach/queue'
import { staffInbox } from '@/lib/messaging/queries'
import { splitLater, stepsFrom } from '@/lib/next/steps'
import { residentIdInWorld, residentWorldFilter, unitIdInWorld } from '@/lib/simulation/world'
import { daysSinceCeil, getDateDaysAgo } from '@/lib/utils'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import { buildVolunteeringQueue } from '@/lib/volunteering/queue'

type StaffUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>

async function loadDesk(user: StaffUser, now: Date) {
  const viewer: StaffCapabilities = user
  const show = (section: DashboardSection) => sectionVisible(viewer, section)
  const reachAll = hasAllDomainReach(viewer)
  // Which caseload queue this desk works, if any — derived from its board.
  const caseloadQueue = caseloadQueueFor(viewer.role)
  // Which care seat this person works. Derived from the role: the pairing is
  // already SSOT in config/care.ts and must never be restated as a literal.
  const viewerSeat = STAFF_ROLE_CARE_DOMAIN[viewer.role]
  const recentSince = getDateDaysAgo(PROBLEM_DETECTION.recentIncidentsDays)

  const [
    residents,
    placements,
    recentIncidents,
    pendingTransfersRaw,
    unfinishedMovesRaw,
    proposalsRaw,
    myCaseloadResidentIds,
    openMaintenanceRaw,
    placeholderScope,
    inboxThreads,
    followUpTriage,
    agreementsToReview,
    jobCaseload,
    applicationsWaiting,
    approvalsPending,
    teamTasks,
    laterRows,
  ] = await Promise.all([
    show('matching')
      ? db.query.resident.findMany({
          where: and(
            inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
            residentWorldFilter(user),
          ),
          columns: { ...RESIDENT_NAME_SELECT, status: true, createdAt: true },
        })
      : [],
    show('checkIns')
      ? db.query.placement.findMany({
          where: and(eq(placement.status, 'ACTIVE'), residentIdInWorld(user, placement.residentId)),
          columns: {
            id: true,
            startDate: true,
          },
          with: {
            resident: {
              columns: { ...RESIDENT_NAME_SELECT, supportLevel: true },
            },
            housingUnit: {
              columns: { code: true },
            },
            checkIns: {
              orderBy: [desc(satisfactionCheckIn.createdAt)],
              limit: 1,
              columns: { createdAt: true },
            },
          },
        })
      : [],
    show('incidents') || show('criticalIncidents')
      ? db.query.incident.findMany({
          where: and(
            // An open critical one never ages out of sight.
            or(
              gte(incident.date, recentSince),
              and(eq(incident.severity, 'CRITICAL'), isNull(incident.resolvedAt)),
            ),
            unitIdInWorld(user, incident.housingUnitId),
          ),
          columns: {
            id: true,
            type: true,
            category: true,
            severity: true,
            date: true,
            resolvedAt: true,
            housingUnitId: true,
          },
          with: {
            housingUnit: { columns: { code: true } },
          },
          orderBy: [desc(incident.date)],
        })
      : [],
    show('transferRequests')
      ? db.query.transferRequest.findMany({
          where: and(
            eq(transferRequest.status, 'PENDING'),
            residentIdInWorld(user, transferRequest.residentId),
          ),
          columns: {
            id: true,
            createdAt: true,
          },
          with: {
            resident: { columns: RESIDENT_NAME_SELECT },
            currentPlacement: {
              columns: {},
              with: { housingUnit: { columns: { code: true } } },
            },
          },
          orderBy: [asc(transferRequest.createdAt)],
        })
      : [],
    // «Umzug nicht abgeschlossen» rides with the transfer queue: the same desk
    // (Liegenschaften) finishes the move.
    show('transferRequests') ? listUnfinishedMoves(user) : [],
    show('proposals') ? getProposalsAwaitingStaff(user) : [],
    // "My clients" across every seat this person holds, for the renewals and
    // the learning figure.
    show('learning') || show('renewals')
      ? db.query.careAssignment.findMany({
          where: eq(careAssignment.staffId, user.id),
          columns: { residentId: true },
        })
      : [],
    // Liegenschaften works maintenance one request at a time, so it gets the
    // list, not only the count. Oldest first: the longest wait leads.
    show('maintenance')
      ? db.query.maintenanceRequest.findMany({
          where: and(
            inArray(maintenanceRequest.status, ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD']),
            unitIdInWorld(user, maintenanceRequest.housingUnitId),
          ),
          columns: { id: true, title: true, priority: true, createdAt: true },
          with: { housingUnit: { columns: { code: true } } },
          orderBy: [asc(maintenanceRequest.createdAt)],
        })
      : [],
    // Every queue below leaves placeholders out (nobody is serving them), so
    // the scope is needed wherever a queue of people is built.
    show('learning') || show('checkIns') || show('caseload')
      ? loadPlaceholderScope(user)
      : EMPTY_PLACEHOLDER_SCOPE,
    // Who is waiting for an answer. `staffInbox()` already sorts oldest-wait
    // first and carries `waitingSince`; the dashboard simply reads what the
    // inbox page has always had to itself.
    show('messages') ? staffInbox(user) : [],
    // Follow-ups the caseworker scheduled that have since passed.
    //
    // `getIncidentsNeedingFollowUp()` has always done this triage — overdue,
    // due today/tomorrow, urgent — with unit and subject on every row, and it
    // was rendered by NOTHING. Only the nightly email read
    // `nextFollowUpDate`. The conflict ladder's review dates are what make "a
    // broken agreement escalates" true, and from inside the product nobody
    // could see which ones had slipped.
    //
    // Gated with the rest of conflict OPERATIONS (`incidents:write`), not with
    // read-only sight of a conflict: a coach who may see that their client's
    // household is in trouble should not be handed the ladder's work queue.
    show('incidents')
      ? getIncidentsNeedingFollowUp(user)
      : Promise.resolve({ overdue: [], dueSoon: [], urgent: [] }),
    show('incidents')
      ? db.query.conflictAgreement
          .findMany({
            where: and(isNull(conflictAgreement.reviewedAt), lt(conflictAgreement.reviewDate, now)),
            columns: { reviewDate: true },
            with: {
              incident: {
                columns: { id: true, resolvedAt: true, nextFollowUpDate: true },
                with: {
                  subject: { columns: { ...RESIDENT_NAME_SELECT, isSimulated: true } },
                  housingUnit: { columns: { code: true, isSimulated: true } },
                },
              },
            },
          })
          .then((rows) =>
            rows.filter(
              ({ incident: row }) =>
                !row.resolvedAt &&
                !row.nextFollowUpDate &&
                row.housingUnit.isSimulated === (user.isSimulated === true),
            ),
          )
      : [],
    // The specialist's own caseload, with what they'd need to know about it.
    //
    // Scoped to THEIR seat rather than to every client: a coach's queue is the
    // people they hold, and a product-wide list would recreate the aggregate
    // that told them nothing. Only fetched for a viewer whose work this is —
    // `learning:write` is the integration domains' verb.
    //
    // The seat is DERIVED from the viewer's role. It was the literal `'JOB'`,
    // which meant the Freiwilligenarbeit coordinator's caseload was never fetched at all: those seats are
    // `VOLUNTEERING`, so the query returned nothing and that dashboard resolved
    // to "Alles unter Kontrolle" every morning. The fix written for the Jobcoach on
    // 2026-09-02 had been applied to the instance, not the class.
    show('caseload') && caseloadQueue && viewerSeat
      ? db.query.careAssignment.findMany({
          where: and(eq(careAssignment.staffId, user.id), eq(careAssignment.role, viewerSeat)),
          columns: {},
          with: {
            resident: {
              // RESIDENT_NAME_SELECT already carries `id`, `code` and
              // `displayName`; naming `id` again would be redundant, not wrong.
              columns: { ...RESIDENT_NAME_SELECT, createdAt: true },
              with: {
                goals: { columns: { goal: true } },
                learningRecords: { columns: { kind: true, status: true, updatedAt: true } },
                // `createdBy` and `supportedByUserId` are what separate contact
                // from a request for one. @see lib/jobcoach/queue.ts
                opportunityApplications: {
                  // `opportunityId` is what lets the queue row link at the
                  // thread instead of the dossier.
                  columns: {
                    opportunityId: true,
                    stage: true,
                    createdBy: true,
                    supportedByUserId: true,
                  },
                  // Which desk answers the request: a Jobcoach answers work
                  // listings, Freiwilligenarbeit the rest.
                  // `taskMix` lets the queue compare a place with the goals the
                  // client stated. @see lib/jobcoach/queue.ts goalNotInContact
                  with: { opportunity: { columns: { kind: true, taskMix: true } } },
                },
              },
            },
          },
        })
      : [],
    // Every request a resident raised that nobody has taken up, for everyone
    // who may answer it — not only the holder of that resident's seat.
    // @see lib/inbox/waiting.ts
    show('applications') ? waitingApplications(viewer) : [],
    show('approvals')
      ? pendingFactQueue(
          { userId: user.id, scope: viewer.scope, ownDomain: ownSeat(viewer.role) },
          user,
        )
      : [],
    show('teamTasks') ? loadTeamTasks(user, now) : [],
    db.query.staffStepLater.findMany({
      where: and(eq(staffStepLater.userId, user.id), gte(staffStepLater.until, now)),
      columns: { stepId: true, until: true },
    }),
  ])

  /**
   * Threads where a Klient*in is waiting, longest first.
   *
   * `staffInbox()` sorts that way already and puts waiting threads ahead of
   * quiet ones, so the first entry IS the person who has waited longest —
   * which is what the tile leads with.
   */
  const waitingThreads = inboxThreads
    .filter((thread) => thread.waitingCount > 0 && thread.waitingSince)
    .map((thread) => ({
      id: thread.id,
      residentId: thread.resident.id,
      name: residentName(thread.resident),
      href: deskHref(thread.resident.id, thread.desk),
      waitingSince: thread.waitingSince as Date,
    }))

  /**
   * Follow-ups whose review date has passed and whose incident is still open.
   *
   * Only the overdue ones reach the dashboard. "Due tomorrow" is not yet a
   * failure and would crowd out the ones that already slipped — the triage
   * still computes it, and /incidents is where you go to look ahead.
   */
  const datedFollowUps = followUpTriage.overdue.map((row) => ({
    id: row.id,
    subject: row.subject ? residentName(row.subject) : null,
    unitCode: row.housingUnit?.code ?? null,
    daysOverdue: row.nextFollowUpDate ? daysSinceCeil(row.nextFollowUpDate) : 0,
  }))
  // An agreement carries its own day to look back. Without this one, that day
  // passed in silence whenever the incident had no follow-up date as well.
  const listed = new Set(datedFollowUps.map((row) => row.id))
  const overdueFollowUps = [
    ...datedFollowUps,
    ...agreementsToReview
      .filter(({ incident: row }) => !listed.has(row.id))
      .map(({ incident: row, reviewDate }) => ({
        id: row.id,
        subject: row.subject ? residentName(row.subject) : null,
        unitCode: row.housingUnit?.code ?? null,
        daysOverdue: daysSinceCeil(reviewDate, now),
      })),
  ]

  /**
   * Insurances and permits running out — the tile this whole feature exists
   * for. Filtered by the SAME per-kind rule the approvals queue uses, so a
   * Jobcoach sees permits and never an insurance, and somebody without
   * `clientFacts:read` sees none of it at all.
   */
  // Narrowed to the viewer's OWN clients unless they reach every domain —
  // the same rule the approvals queue applies by seat, so the two tiles on
  // one screen can no longer disagree about whose renewals are whose.
  const myResidentIds = new Set(myCaseloadResidentIds.map((row) => row.residentId))
  const expiringRenewals = show('renewals')
    ? (await expiringFacts(now, user))
        .filter((fact) =>
          mayReadFact(fact.kind, {
            scope: viewer.scope,
            seatsForClient: viewerSeat ? [viewerSeat] : [],
          }),
        )
        .filter((fact) => reachAll || myResidentIds.has(fact.resident.id))
        .map((fact) => ({
          id: fact.id,
          kind: fact.kind,
          residentId: fact.resident.id,
          name: residentName(fact.resident),
          label: fact.label,
          daysLeft: fact.daysLeft,
        }))
    : []

  // A request waits on the desk that answers its kind of listing. Without this
  // the Jobcoach's hero named a volunteering request that the request list on
  // the same page (rightly) did not show, and the task list repeated it — one
  // person three times, with counts that disagreed. Other threads stay in, so
  // what counts as contact is unchanged.
  const seatKinds: readonly string[] = boardOpportunityKinds(deskFor(viewer.role).integrationBoard)
  const caseloadClients = servedRows(jobCaseload, (row) => row.resident.id, placeholderScope).map(
    ({ resident }) => ({
      residentId: resident.id,
      name: residentName(resident),
      createdAt: resident.createdAt,
      learningRecords: resident.learningRecords,
      applications: resident.opportunityApplications
        .filter(
          (application) =>
            !isAwaitingAnswer(application) || seatKinds.includes(application.opportunity.kind),
        )
        .map((application) => ({ ...application, taskMix: application.opportunity.taskMix })),
    }),
  )
  // Shown beside the name only; it neither sorts nor selects anybody.
  const t = createTranslator('de')
  const wantsOf = new Map(
    (jobCaseload ?? []).map(({ resident }) => [
      resident.id,
      resident.goals.map(({ goal }) => t(GOALS[goal].labelKey)).join(', '),
    ]),
  )
  // The help each client asked for, and — only where they shared their
  // profile — the goals they stated. @see lib/career/caseload.ts
  const caseloadCareers =
    caseloadQueue === 'job'
      ? await careersForCaseload(
          caseloadClients.map((client) => client.residentId),
          user,
        )
      : new Map()

  // One caseload, the signals of whichever domain the viewer works. The Freiwilligenarbeit coordinator's
  // questions are not the Jobcoach's — "has anyone answered them, and is anyone doing
  // anything with other people" rather than "have they reached the labour
  // market" — so the rows differ even though the fetch is identical.
  const jobQueue =
    caseloadQueue === 'job' ? buildJobQueue(caseloadClients, now, caseloadCareers) : []
  const volunteeringQueue =
    caseloadQueue === 'volunteering' ? buildVolunteeringQueue(caseloadClients, now) : []

  // Overdue Check-ins (using config intervals)

  // Calculate check-in status for every placement somebody is serving. A
  // placeholder's flat is real, but nobody lives behind the profile yet, so a
  // check-in with them is not a task. @see lib/analytics/real-data.ts
  const servedPlacements = servedRows(placements, (p) => p.resident.id, placeholderScope)
  const checkInStatuses = servedPlacements.map((p) => {
    const supportLevel = p.resident.supportLevel || 'STANDARD'
    const intervalDays = getCheckInInterval(supportLevel)
    const lastCheckIn = p.checkIns?.[0]
    const daysSinceCheckIn = lastCheckIn
      ? daysSinceCeil(lastCheckIn.createdAt, now)
      : daysSinceCeil(p.startDate, now)

    const daysUntilDue = intervalDays - daysSinceCheckIn
    const isOverdue = daysSinceCheckIn > intervalDays
    const isVeryOverdue = daysSinceCheckIn > intervalDays + VERY_OVERDUE_THRESHOLD_DAYS
    const isDueSoon = !isOverdue && daysUntilDue <= 7 && daysUntilDue >= 0

    return {
      id: p.id,
      residentCode: p.resident.code,
      residentDisplayName: p.resident.displayName,
      residentId: p.resident.id,
      unitCode: p.housingUnit.code,
      daysSinceLastCheckIn: daysSinceCheckIn,
      daysUntilDue,
      supportLevel,
      isOverdue,
      isVeryOverdue,
      isDueSoon,
    }
  })

  const overdueCheckIns = checkInStatuses
    .filter((p) => p.isOverdue)
    .sort((a, b) => b.daysSinceLastCheckIn - a.daysSinceLastCheckIn)

  const dueSoonCheckIns = checkInStatuses
    .filter((p) => p.isDueSoon)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue)

  const totalPlacements = servedPlacements.length

  // Unplaced Residents

  const unplacedResidents = residents
    .filter((r) => r.status === 'ACTIVE')
    .map((r) => ({
      id: r.id,
      code: r.code,
      displayName: r.displayName,
      createdAt: r.createdAt,
    }))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

  // Critical Incidents (Unresolved)

  const criticalIncidents = recentIncidents
    .filter((i) => i.severity === 'CRITICAL' && !i.resolvedAt)
    .map((i) => ({
      id: i.id,
      type: i.type,
      unitCode: i.housingUnit?.code || 'Unbekannt',
      unitId: i.housingUnitId,
      daysSinceCreated: daysSinceCeil(i.date, now),
    }))

  // Conflict-free Days (Interpersonal incidents only)

  const interpersonalIncidents = recentIncidents.filter(
    (i) => i.category === 'INTERPERSONAL' && i.date >= recentSince,
  )
  let conflictFreeDays: number = PROBLEM_DETECTION.recentIncidentsDays

  if (interpersonalIncidents.length > 0) {
    const mostRecent = interpersonalIncidents[0] // already sorted by date desc
    conflictFreeDays = daysSinceCeil(mostRecent.date, now)
  }

  // Problem Units - EVIDENCE-BASED (actual incidents, not theoretical compatibility)

  // Group incidents by unit and calculate problem score
  // Element-level type: `typeof recentIncidents` is now a union with the
  // empty-array branch of the role-gated fetch, and pushing into a union of
  // arrays collapses to never.
  const unitIncidentMap = new Map<
    string,
    {
      code: string
      incidentCount: number
      problemScore: number
      recentIncidents: (typeof recentIncidents)[number][]
      unresolvedCount: number
    }
  >()

  for (const incident of interpersonalIncidents) {
    const unitId = incident.housingUnitId
    const existing = unitIncidentMap.get(unitId) || {
      code: incident.housingUnit?.code || 'Unbekannt',
      incidentCount: 0,
      problemScore: 0,
      recentIncidents: [],
      unresolvedCount: 0,
    }

    existing.incidentCount++
    existing.problemScore +=
      INCIDENT_SEVERITY_WEIGHTS[incident.severity as keyof typeof INCIDENT_SEVERITY_WEIGHTS] || 1
    existing.recentIncidents.push(incident)
    if (!incident.resolvedAt) {
      existing.unresolvedCount++
    }

    unitIncidentMap.set(unitId, existing)
  }

  // Only flag units with sufficient incidents
  const problemUnits = Array.from(unitIncidentMap.entries())
    .filter(([, data]) => data.incidentCount >= PROBLEM_DETECTION.minIncidentsToFlag)
    .map(([id, data]) => ({
      id,
      code: data.code,
      incidentCount: data.incidentCount,
      problemScore: data.problemScore,
      unresolvedCount: data.unresolvedCount,
      // Show most common incident type
      primaryIssue: getMostCommonIncidentType(data.recentIncidents),
    }))
    .sort((a, b) => b.problemScore - a.problemScore)
    .slice(0, DISPLAY_LIMITS.problemUnits)

  // Cross-pillar queues (transfers, governance)

  const pendingTransfers = pendingTransfersRaw.map((t) => ({
    id: t.id,
    residentCode: t.resident.code,
    residentDisplayName: t.resident.displayName,
    unitCode: t.currentPlacement?.housingUnit.code ?? null,
    daysSinceCreated: daysSinceCeil(t.createdAt, now),
  }))

  const unfinishedMoves = unfinishedMovesRaw.map((row) => ({
    residentId: row.residentId,
    name: row.name,
    unitCode: row.fromUnit?.code ?? null,
    daysSince: row.since ? daysSinceCeil(row.since, now) : null,
  }))

  const proposalsAwaitingStaff = proposalsRaw.map((p) => ({
    id: p.id,
    title: p.title,
    unitCode: p.housingUnit.code,
    daysWaiting: daysSinceCeil(p.decidedAt ?? p.updatedAt, now),
  }))

  /** What the start page shows, as it reaches the browser. */
  const work = {
    viewer,
    now,
    waitingApplications: applicationsWaiting,
    teamTasks,
    pendingApprovals: approvalsPending.map((item) => ({
      id: item.id,
      residentId: item.resident.id,
      name: residentName(item.resident),
      summary: item.summary,
      since: item.createdAt,
    })),
    wantsOf,
    jobQueue,
    volunteeringQueue,
    waitingThreads,
    overdueFollowUps,
    expiringFacts: expiringRenewals,
    totalPlacements,
    overdueCheckIns,
    dueSoonCheckIns,
    unplacedResidents,
    criticalIncidents,
    problemUnits,
    pendingTransfers,
    unfinishedMoves,
    proposalsAwaitingStaff,
    conflictFreeDays,
    openMaintenance: openMaintenanceRaw.map((row) => ({
      id: row.id,
      title: row.title,
      unitCode: row.housingUnit?.code ?? '—',
      priority: row.priority,
      daysOpen: daysSinceCeil(row.createdAt, now),
    })),
  }

  return {
    work,
    later: new Map(laterRows.map((row) => [row.stepId, row.until])),
    /** For the figures beside the work, which narrow by the same people. */
    placeholderScope,
    myResidentIds,
  }
}

/** The signed-in colleague's steps: what is due, and what they put aside. */
export const loadMySteps = cache(async () => {
  const user = await getCurrentUser()
  if (!user || user.role === CONTRACTOR_ROLE) return null
  const now = new Date()
  const { work, later, ...people } = await loadDesk(user, now)
  return { work, people, ...splitLater(stepsFrom(work), later, now) }
})

/** The most common kind among a unit's incidents. */
function getMostCommonIncidentType(incidents: { type: string }[]): string {
  const typeCounts = new Map<string, number>()
  for (const i of incidents) {
    typeCounts.set(i.type, (typeCounts.get(i.type) || 0) + 1)
  }

  let maxType = ''
  let maxCount = 0
  typeCounts.forEach((count, type) => {
    if (count > maxCount) {
      maxType = type
      maxCount = count
    }
  })

  return maxType
}
