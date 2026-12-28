/**
 * The queues of one colleague's desk, loaded once per request.
 *
 * The start page shows them, `stepsFrom` turns them into the one list of next
 * steps, and /api/next asks for that list on every other page. A queue the desk
 * does not hold is never queried (config/dashboard.ts decides).
 */
import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { cache } from 'react'
import { and, eq, gte } from 'drizzle-orm'
import type { DeskTotals } from '@/components/dashboard/types'
import { getCurrentUser } from '@/lib/auth'
import { CONTRACTOR_ROLE, hasAllDomainReach, type StaffCapabilities } from '@/lib/auth/role-policy'
import { careersForCaseload } from '@/lib/career/caseload'
import { ownSeats } from '@/lib/client-facts/access'
import { CLIENT_FACT_KINDS, mayReadFact } from '@/lib/client-facts/policy'
import { pendingFactQueue } from '@/lib/client-facts/queue'
import { expiringQueue } from '@/lib/client-facts/renewals'
import { sectionVisible, type DashboardSection } from '@/lib/config/dashboard'
import { GOALS } from '@/lib/config/goals'
import { deskHref } from '@/lib/config/message-desks'
import { boardOpportunityKinds } from '@/lib/config/opportunities'
import { CASELOAD_SEAT, caseloadQueueFor, deskFor } from '@/lib/config/roles'
import { PROBLEM_DETECTION } from '@/lib/config/thresholds'
import { careAssignment, db, staffStepLater } from '@/lib/db'
import { proposalsAwaitingStaffQueue } from '@/lib/governance/queries'
import { listUnfinishedMoves } from '@/lib/housing-ops/queries'
import { createTranslator } from '@/lib/i18n'
import { DESK_QUEUE, NO_QUEUE, type QueuePage } from '@/lib/inbox/queue'
import { loadTeamTasks } from '@/lib/inbox/team-tasks'
import { waitingApplications } from '@/lib/inbox/waiting'
import { buildJobQueue, isAwaitingAnswer } from '@/lib/jobcoach/queue'
import { staffInbox } from '@/lib/messaging/queries'
import { splitLater, stepsFrom } from '@/lib/next/steps'
import { checkInQueues } from '@/lib/residents/check-ins'
import { inViewerWorld } from '@/lib/simulation/world'
import { daysSinceCeil } from '@/lib/utils'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import { buildVolunteeringQueue } from '@/lib/volunteering/queue'
import {
  conflictPicture,
  criticalQueue,
  followUpQueue,
  repairQueue,
  transferQueue,
  unplacedQueue,
} from './queues'

type StaffUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>

/** What the desk shows: per queue the longest waits, and beside it how many there are. */
async function loadDesk(user: StaffUser, now: Date, about: string | null) {
  const viewer: StaffCapabilities = user
  const show = (section: DashboardSection) => sectionVisible(viewer, section)
  // Which caseload queue this desk works, if any — derived from its board.
  const caseloadQueue = caseloadQueueFor(viewer.role)
  const seats = ownSeats(viewer.role)

  const laterRows = await db.query.staffStepLater.findMany({
    where: and(eq(staffStepLater.userId, user.id), gte(staffStepLater.until, now)),
    columns: { stepId: true, until: true },
  })
  // What somebody put aside is loaded and then left out: it must not use up
  // the places of what is due.
  const page: QueuePage = { limit: DESK_QUEUE + laterRows.length, about }

  const [
    unplaced,
    checkIns,
    critical,
    conflicts,
    followUps,
    transfers,
    unfinished,
    proposals,
    repairs,
    inbox,
    renewals,
    jobCaseload,
    requests,
    approvals,
    team,
  ] = await Promise.all([
    show('matching') ? unplacedQueue(user, page) : NO_QUEUE,
    show('checkIns')
      ? checkInQueues(user, now, page)
      : { overdue: NO_QUEUE, soon: NO_QUEUE, people: 0 },
    show('criticalIncidents') ? criticalQueue(user, now, page) : NO_QUEUE,
    show('incidents') || show('criticalIncidents')
      ? conflictPicture(user, now)
      : { problemUnits: [], conflictFreeDays: PROBLEM_DETECTION.recentIncidentsDays },
    // Gated with the rest of conflict OPERATIONS (`incidents:write`), not with
    // read-only sight of a conflict: a coach who may see that their client's
    // household is in trouble should not be handed the ladder's work queue.
    show('incidents') ? followUpQueue(user, now, page) : NO_QUEUE,
    show('transferRequests') ? transferQueue(user, now, page) : NO_QUEUE,
    // «Umzug nicht abgeschlossen» rides with the transfer queue: the same desk
    // (Liegenschaften) finishes the move.
    show('transferRequests') ? listUnfinishedMoves(user, page) : NO_QUEUE,
    show('proposals') ? proposalsAwaitingStaffQueue(user, page) : NO_QUEUE,
    show('maintenance') ? repairQueue(user, now, page) : NO_QUEUE,
    show('messages')
      ? staffInbox(user, { ...page, waitingOnly: true })
      : { threads: [], total: 0, waiting: 0 },
    // Insurances and permits running out. Narrowed by the SAME rules as the
    // approvals queue: only kinds this desk may read (a Jobcoach sees permits
    // and never an insurance), and only the viewer's own clients unless they
    // reach every domain.
    show('renewals')
      ? expiringQueue(now, user, {
          kinds: CLIENT_FACT_KINDS.filter((kind) =>
            mayReadFact(kind, { scope: viewer.scope, seatsForClient: seats }),
          ),
          clientsOf: hasAllDomainReach(viewer) ? undefined : user.id,
          page,
        })
      : NO_QUEUE,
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
    show('caseload') && caseloadQueue
      ? db.query.careAssignment.findMany({
          where: and(
            eq(careAssignment.staffId, user.id),
            eq(careAssignment.role, CASELOAD_SEAT[caseloadQueue]),
          ),
          columns: {},
          with: {
            resident: {
              // RESIDENT_NAME_SELECT already carries `id`, `code` and
              // `displayName`; naming `id` again would be redundant, not wrong.
              columns: {
                ...RESIDENT_NAME_SELECT,
                createdAt: true,
                isPlaceholder: true,
                isSimulated: true,
              },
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
    show('applications') ? waitingApplications(viewer, page) : NO_QUEUE,
    show('approvals')
      ? pendingFactQueue({ userId: user.id, scope: viewer.scope, ownDomains: seats }, user, page)
      : NO_QUEUE,
    show('teamTasks') ? loadTeamTasks(user, now, page) : { ...NO_QUEUE, totals: {} },
  ])

  // A placeholder has nobody behind it yet, and the other world is not this
  // viewer's: neither is anybody's work. @see lib/analytics/real-data.ts
  const served = jobCaseload.filter(
    ({ resident }) => !resident.isPlaceholder && inViewerWorld(user, resident),
  )

  // A request waits on the desk that answers its kind of listing. Without this
  // the Jobcoach's hero named a volunteering request that the request list on
  // the same page (rightly) did not show, and the task list repeated it — one
  // person three times, with counts that disagreed. Other threads stay in, so
  // what counts as contact is unchanged.
  const seatKinds: readonly string[] = boardOpportunityKinds(deskFor(viewer.role).integrationBoard)
  const caseloadClients = served.map(({ resident }) => ({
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
  }))
  // Shown beside the name only; it neither sorts nor selects anybody.
  const t = createTranslator(STAFF_LANGUAGE)
  const wantsOf = new Map(
    served.map(({ resident }) => [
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

  /** What the start page shows, as it reaches the browser. */
  const work = {
    viewer,
    now,
    criticalIncidents: critical.rows,
    overdueFollowUps: followUps.rows,
    overdueCheckIns: checkIns.overdue.rows,
    dueSoonCheckIns: checkIns.soon.rows,
    totalPlacements: checkIns.people,
    proposalsAwaitingStaff: proposals.rows.map((p) => ({
      id: p.id,
      title: p.title,
      unitCode: p.unitCode,
      daysWaiting: daysSinceCeil(p.since, now),
    })),
    ...conflicts,
    // Longest wait first: the first entry IS who has waited longest, which is
    // what the tile leads with.
    waitingThreads: inbox.threads.map((thread) => ({
      id: thread.id,
      residentId: thread.resident.id,
      name: residentName(thread.resident),
      href: deskHref(thread.resident.id, thread.desk),
      waitingSince: thread.waitingSince as Date,
    })),
    waitingApplications: requests.rows,
    pendingApprovals: approvals.rows.map((item) => ({
      id: item.id,
      residentId: item.resident.id,
      name: residentName(item.resident),
      summary: item.summary,
      since: item.createdAt,
    })),
    expiringFacts: renewals.rows.map((fact) => ({
      id: fact.id,
      kind: fact.kind,
      residentId: fact.resident.id,
      name: residentName(fact.resident),
      label: fact.label,
      daysLeft: fact.daysLeft,
    })),
    jobQueue,
    volunteeringQueue,
    wantsOf,
    unplacedResidents: unplaced.rows,
    pendingTransfers: transfers.rows,
    unfinishedMoves: unfinished.rows.map((row) => ({
      residentId: row.residentId,
      name: row.name,
      unitCode: row.fromUnit?.code ?? null,
      daysSince: row.since ? daysSinceCeil(row.since, now) : null,
    })),
    openMaintenance: repairs.rows,
    teamTasks: team.rows,
    /** How many there are in all, where the list above is only the longest waits. */
    totals: {
      criticalIncidents: critical.total,
      overdueFollowUps: followUps.total,
      overdueCheckIns: checkIns.overdue.total,
      dueSoonCheckIns: checkIns.soon.total,
      proposalsAwaitingStaff: proposals.total,
      waitingThreads: inbox.waiting,
      waitingApplications: requests.total,
      pendingApprovals: approvals.total,
      expiringFacts: renewals.total,
      unplacedResidents: unplaced.total,
      pendingTransfers: transfers.total,
      unfinishedMoves: unfinished.total,
      openMaintenance: repairs.total,
      teamTasks: team.total,
      teamTaskKinds: team.totals,
    } satisfies DeskTotals,
  }

  return { work, later: new Map(laterRows.map((row) => [row.stepId, row.until])) }
}

/**
 * The signed-in colleague's steps: what is due, and what they put aside.
 * `about` is the person whose page is open; their work is always among them.
 */
export const loadMySteps = cache(async (about: string | null) => {
  const user = await getCurrentUser()
  if (!user || user.role === CONTRACTOR_ROLE) return null
  const now = new Date()
  const { work, later } = await loadDesk(user, now, about)
  return { work, ...splitLater(stepsFrom(work), later, now) }
})
