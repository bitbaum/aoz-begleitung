import { residentScopeFilter, type SiteCapabilities } from '@/lib/auth/site-access'
import { residentIdInWorld, residentWorldFilter, type WorldViewer } from '@/lib/simulation/world'
/**
 * Who is waiting for a staff answer — the one definition the Eingang page and
 * the navigation badge both read.
 *
 * ## Why one module
 *
 * A badge that says 3 above a page that says 7 teaches people to ignore the
 * badge. So the badge counts exactly one thing — a PERSON who asked and has not
 * been answered — and the Eingang page renders those same rows at the top.
 * Everything else the page shows (check-ins due, conflict units, renewals) is
 * work the staff member schedules; it is on the page and deliberately not in
 * the number, because nobody is sitting on the other side of it waiting.
 *
 * ## Why an application is everyone's, not one coach's
 *
 * The dashboard used to surface a resident's "Ich habe Interesse" only to the
 * specialist who held that resident's care seat. A resident nobody was assigned
 * to — most of them, on a new instance — raised a hand that no screen showed
 * anyone. Now every staff member who may act on a listing sees the requests
 * for the listings of their half of the integration domain (the Jobcoach the jobs,
 * the Freiwilligenarbeit coordinator the volunteering, Leitung and Betreuung both), whoever holds the file.
 */

import { and, asc, countDistinct, eq, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { hasPermission, type StaffCapabilities } from '@/lib/auth/role-policy'
import { defaultIntegrationBoardForViewer } from '@/lib/config/integration-boards'
import { sectionVisible } from '@/lib/config/dashboard'
import { boardOpportunityKinds, type OpportunityKindId } from '@/lib/config/opportunities'
import { ownSeat } from '@/lib/client-facts/access'
import { pendingFactQueue } from '@/lib/client-facts/queue'
import { awaitingAnswerFilter } from '@/lib/data/opportunities'
import {
  db,
  message,
  messageThread,
  opportunity,
  opportunityApplication,
  resident,
  transferRequest,
} from '@/lib/db'
import { logger } from '@/lib/logger'
import { readableThreadWhere } from '@/lib/messaging/queries'
import { loadTeamTasks } from './team-tasks'
import { residentName } from '@/lib/utils/resident-name'

/** A staff viewer, with the id the seat-scoped queues need. */
export type WaitingViewer = StaffCapabilities & SiteCapabilities & { id: string }

/**
 * The listing kinds whose requests this viewer answers.
 *
 * ALL_DOMAINS reaches every listing. Everyone else works the half of the
 * domain their role opens on — derived from the SAME function that picks the
 * board, so the Eingang can never send a coach requests the board hides.
 */
export function answerableOpportunityKinds(
  viewer: StaffCapabilities,
): readonly OpportunityKindId[] {
  return boardOpportunityKinds(defaultIntegrationBoardForViewer(viewer))
}

export interface WaitingApplication {
  applicationId: string
  opportunityId: string
  opportunityTitle: string
  residentId: string
  name: string
  since: Date
}

/**
 * The WHERE both the list and the badge count use: awaiting an answer, on a
 * listing this viewer answers, from a client of the viewer's world (real
 * colleagues never see a /demo request, personas never a real one).
 */
export function waitingApplicationsWhere(
  kinds: readonly OpportunityKindId[],
  viewer?: WorldViewer | null,
) {
  return and(
    awaitingAnswerFilter(),
    inArray(opportunity.kind, [...kinds]),
    residentIdInWorld(viewer, opportunityApplication.residentId),
  )
}

/**
 * Requests nobody has picked up yet, oldest first. Empty without the verb —
 * unless the caller asks for the READ-ONLY view, which a viewer who may read
 * the board (Betreuung) gets for every kind: who asked, so it can be raised
 * with the person, without it becoming that viewer's task.
 */
export async function waitingApplications(
  viewer: StaffCapabilities,
  { includeReadOnly = false }: { includeReadOnly?: boolean } = {},
): Promise<WaitingApplication[]> {
  const kinds = hasPermission(viewer, 'opportunities:write')
    ? answerableOpportunityKinds(viewer)
    : includeReadOnly && hasPermission(viewer, 'opportunities:read')
      ? boardOpportunityKinds('overview')
      : []
  if (kinds.length === 0) return []

  const rows = await db
    .select({
      applicationId: opportunityApplication.id,
      opportunityId: opportunity.id,
      opportunityTitle: opportunity.title,
      residentId: resident.id,
      code: resident.code,
      displayName: resident.displayName,
      since: opportunityApplication.createdAt,
    })
    .from(opportunityApplication)
    .innerJoin(opportunity, eq(opportunity.id, opportunityApplication.opportunityId))
    .innerJoin(resident, eq(resident.id, opportunityApplication.residentId))
    .where(waitingApplicationsWhere(kinds, viewer))
    .orderBy(asc(opportunityApplication.createdAt))

  return rows.map(({ code, displayName, ...row }) => ({
    ...row,
    name: residentName({ code, displayName }),
  }))
}

// Every count below asks the viewer's DESK as well as the permission
// (`sectionVisible`), so the badge counts exactly the queues their dashboard
// shows — a Betreuerin holds placements:write, but transfer requests are
// Liegenschaften's desk, and a badge counting them sent her looking for work
// her Eingang does not list.

async function waitingApplicationCount(viewer: StaffCapabilities): Promise<number> {
  if (!hasPermission(viewer, 'opportunities:write')) return 0
  if (!sectionVisible(viewer, 'applications')) return 0
  const kinds = answerableOpportunityKinds(viewer)
  if (kinds.length === 0) return 0
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(opportunityApplication)
    .innerJoin(opportunity, eq(opportunity.id, opportunityApplication.opportunityId))
    .where(waitingApplicationsWhere(kinds, viewer))
  return row?.n ?? 0
}

/**
 * Conversations with a message nobody has answered or settled: the same rule
 * `staffInbox()` uses (`unansweredMessages`), as one COUNT rather than a load of
 * every message, because this runs on every staff page.
 */
async function waitingThreadCount(viewer: WaitingViewer): Promise<number> {
  if (!hasPermission(viewer, 'messages:desk') || !sectionVisible(viewer, 'messages')) return 0
  const [row] = await db
    .select({ n: countDistinct(message.threadId) })
    .from(message)
    .innerJoin(messageThread, eq(message.threadId, messageThread.id))
    .innerJoin(resident, eq(messageThread.residentId, resident.id))
    .where(
      and(
        readableThreadWhere(viewer),
        isNotNull(message.authorResidentId),
        or(isNull(messageThread.settledAt), gt(message.createdAt, messageThread.settledAt)),
        sql`not exists (
          select 1 from ${message} answer
          where answer."threadId" = ${messageThread.id}
            and answer."authorResidentId" is null
            and answer."createdAt" >= ${message.createdAt}
        )`,
        residentScopeFilter(viewer) ?? undefined,
        residentWorldFilter(viewer),
      ),
    )
  return Number(row?.n ?? 0)
}

async function pendingTransferCount(viewer: StaffCapabilities): Promise<number> {
  if (!sectionVisible(viewer, 'transferRequests')) return 0
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(transferRequest)
    .where(
      and(
        eq(transferRequest.status, 'PENDING'),
        residentIdInWorld(viewer, transferRequest.residentId),
      ),
    )
  return row?.n ?? 0
}

async function pendingFactCount(viewer: WaitingViewer): Promise<number> {
  if (!sectionVisible(viewer, 'approvals')) return 0
  const items = await pendingFactQueue(
    {
      userId: viewer.id,
      scope: viewer.scope,
      ownDomain: ownSeat(viewer.role),
    },
    viewer,
  )
  return items.length
}

export interface WaitingCounts {
  applications: number
  approvals: number
  messages: number
  transfers: number
  /** Every other queue of theirs. @see lib/config/team-tasks.ts */
  tasks: number
  total: number
}

/** Per-queue counts of people waiting on this viewer. */
export async function waitingCounts(viewer: WaitingViewer): Promise<WaitingCounts> {
  const [applications, approvals, messages, transfers, tasks] = await Promise.all([
    waitingApplicationCount(viewer),
    pendingFactCount(viewer),
    waitingThreadCount(viewer),
    pendingTransferCount(viewer),
    sectionVisible(viewer, 'teamTasks') ? loadTeamTasks(viewer).then((rows) => rows.length) : 0,
  ])
  return {
    applications,
    approvals,
    messages,
    transfers,
    tasks,
    total: applications + approvals + messages + transfers + tasks,
  }
}

/**
 * The badge number, or null when it could not be computed.
 *
 * A badge is a convenience; the page under it must render whether or not the
 * count query succeeds, so a failure here is logged and shown as no badge
 * rather than as an error page on every staff route.
 */
export async function waitingBadgeCount(viewer: WaitingViewer): Promise<number | null> {
  try {
    return (await waitingCounts(viewer)).total
  } catch (error) {
    logger.errorWithCause('Failed to count waiting items for the nav badge', error, {
      userId: viewer.id,
    })
    return null
  }
}
