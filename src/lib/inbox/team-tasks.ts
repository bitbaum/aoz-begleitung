/**
 * The queries behind `config/team-tasks.ts`: every open item that waits on
 * this viewer, oldest first within its kind. The home lists them, the badge
 * counts them; one loader, so the two cannot disagree.
 */
import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import {
  and,
  asc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  not,
  notExists,
  or,
  type SQL,
} from 'drizzle-orm'
import { hasAllDomainReach, type StaffCapabilities } from '@/lib/auth/role-policy'
import { residentScopeFilter, type SiteCapabilities } from '@/lib/auth/site-access'
import { cvLookOpen } from '@/lib/career/preparation'
import { CV_ASKED } from '@/lib/config/readiness'
import { seatsOfRole, writableCareDomains } from '@/lib/config/care'
import { GOALS, goalsOfSeat } from '@/lib/config/goals'
import { INSPECTION_KIND_LABELS } from '@/lib/config/inspections'
import { boardOpportunityKinds } from '@/lib/config/opportunities'
import { defaultIntegrationBoardForViewer } from '@/lib/config/integration-boards'
import { leadQueue } from '@/lib/leads/queue'
import { goneQuiet, quietSpans } from '@/lib/opportunities/quiet'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { teamTaskKindsFor, type TeamTask, type TeamTaskKind } from '@/lib/config/team-tasks'
import { INCIDENT_TYPE_LABELS_SHORT, getLabel } from '@/lib/constants/labels'
import {
  activity,
  appointment,
  careAssignment,
  careerProfile,
  clientFoundListing,
  clientGoal,
  complaint,
  conflictAgreement,
  db,
  housingUnit,
  incident,
  inspection,
  marketplacePost,
  marketplaceReport,
  opportunity,
  opportunityApplication,
  partnerListing,
  resident,
  transferRequest,
  trialCheckIn,
  user,
  workPreparation,
} from '@/lib/db'
import {
  opportunityWorldFilter,
  residentIdInWorld,
  residentWorldFilter,
  unitIdInWorld,
  viewerWorld,
  type WorldViewer,
} from '@/lib/simulation/world'
import { ATTENTION_LABELS } from '@/lib/tandem/attention-labels'
import { attentionOf, loadCoordination } from '@/lib/tandem/coordination'
import { formatZurichDateTime } from '@/lib/utils/local-time'
import { createTranslator } from '@/lib/i18n'
import { residentName } from '@/lib/utils/resident-name'

import {
  cutTo,
  DESK_QUEUE,
  firstAbout,
  NO_QUEUE,
  queueOf,
  totalRows,
  type Queue,
  type QueuePage,
} from './queue'

export type TeamTaskViewer = StaffCapabilities & SiteCapabilities & WorldViewer & { id: string }

type Row = Omit<TeamTask, 'kind'>
type Loader = (viewer: TeamTaskViewer, now: Date, page: QueuePage) => Promise<Queue<Row>>

const NAME = { code: resident.code, displayName: resident.displayName }

/** The listing kinds this viewer's half of the integration domain answers. */
const boardKinds = (viewer: TeamTaskViewer) => [
  ...boardOpportunityKinds(defaultIntegrationBoardForViewer(viewer)),
]

const LOADERS: Record<TeamTaskKind, Loader> = {
  // A report nobody has planned a next step for. Critical ones have their own
  // banner; the rest used to be found only by opening the list.
  reports: async (viewer, _now, page) => {
    const rows = await db
      .select({
        total: totalRows,
        id: incident.id,
        type: incident.type,
        since: incident.createdAt,
        unit: housingUnit.code,
      })
      .from(incident)
      .innerJoin(housingUnit, eq(housingUnit.id, incident.housingUnitId))
      .where(
        and(
          isNull(incident.resolvedAt),
          isNull(incident.nextFollowUpDate),
          ne(incident.severity, 'CRITICAL'),
          unitIdInWorld(viewer, incident.housingUnitId),
          notExists(
            db
              .select({ id: conflictAgreement.id })
              .from(conflictAgreement)
              .where(eq(conflictAgreement.incidentId, incident.id)),
          ),
        ),
      )
      .orderBy(asc(incident.createdAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: getLabel(INCIDENT_TYPE_LABELS_SHORT, row.type),
      detail: row.unit,
      href: `/incidents/${row.id}`,
      since: row.since,
    }))
  },

  // Mine by name; or for my domain with nobody (or somebody who has left) named.
  appointments: async (viewer, _now, page) => {
    const domains = seatsOfRole(viewer.role)
    const mine = hasAllDomainReach(viewer)
      ? undefined
      : or(
          eq(appointment.staffId, viewer.id),
          domains.length > 0
            ? and(
                inArray(appointment.domain, domains),
                or(isNull(appointment.staffId), eq(user.active, false)),
              )
            : undefined,
        )
    const rows = await db
      .select({
        total: totalRows,
        id: appointment.id,
        residentId: resident.id,
        ...NAME,
        startsAt: appointment.startsAt,
        since: appointment.createdAt,
      })
      .from(appointment)
      .innerJoin(resident, eq(resident.id, appointment.residentId))
      .leftJoin(user, eq(user.id, appointment.staffId))
      .where(
        and(
          eq(appointment.status, 'REQUESTED'),
          residentWorldFilter(viewer),
          residentScopeFilter(viewer) ?? undefined,
          mine,
        ),
      )
      .orderBy(...firstAbout(page, appointment.residentId), asc(appointment.createdAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: residentName(row),
      detail: formatZurichDateTime(row.startsAt),
      href: `/residents/${row.residentId}?tab=overview#termine`,
      since: row.since,
    }))
  },

  // Chosen by the client, taken on by nobody: for whoever holds the seat, or
  // for the whole desk while the seat is empty.
  goals: async (viewer, _now, page) => {
    const seats = writableCareDomains(viewer)
    const goals = seats.flatMap(goalsOfSeat)
    if (goals.length === 0) return NO_QUEUE
    const heldBy = (condition: SQL) =>
      exists(
        db
          .select({ id: careAssignment.id })
          .from(careAssignment)
          .innerJoin(user, eq(user.id, careAssignment.staffId))
          .where(
            and(
              eq(careAssignment.residentId, clientGoal.residentId),
              inArray(careAssignment.role, seats),
              condition,
            ),
          ),
      )
    const rows = await db
      .select({
        total: totalRows,
        id: clientGoal.id,
        goal: clientGoal.goal,
        residentId: resident.id,
        ...NAME,
        since: clientGoal.createdAt,
      })
      .from(clientGoal)
      .innerJoin(resident, eq(resident.id, clientGoal.residentId))
      .where(
        and(
          isNull(clientGoal.takenById),
          inArray(clientGoal.goal, goals),
          inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
          residentWorldFilter(viewer),
          residentScopeFilter(viewer) ?? undefined,
          hasAllDomainReach(viewer)
            ? undefined
            : or(heldBy(eq(user.id, viewer.id)), not(heldBy(eq(user.active, true)))),
        ),
      )
      .orderBy(...firstAbout(page, clientGoal.residentId), asc(clientGoal.createdAt))
      .limit(page.limit)
    const t = createTranslator(STAFF_LANGUAGE)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: residentName(row),
      detail: t(GOALS[row.goal].labelKey),
      href: `/residents/${row.residentId}`,
      since: row.since,
    }))
  },

  // Asked for a look at their CV: mine, or nobody's.
  cvLooks: async (viewer, _now, page) => {
    const held = (holder: SQL | undefined) =>
      exists(
        db
          .select({ one: careAssignment.id })
          .from(careAssignment)
          .innerJoin(user, eq(user.id, careAssignment.staffId))
          .where(
            and(
              eq(careAssignment.residentId, resident.id),
              eq(careAssignment.role, 'JOB'),
              holder,
            ),
          ),
      )
    const rows = await db
      .select({
        total: totalRows,
        id: resident.id,
        ...NAME,
        since: workPreparation.doneAt,
      })
      .from(workPreparation)
      .innerJoin(resident, eq(resident.id, workPreparation.residentId))
      .innerJoin(careerProfile, eq(careerProfile.residentId, resident.id))
      .where(
        and(
          eq(workPreparation.topic, CV_ASKED),
          eq(careerProfile.shareWithCoaches, true),
          cvLookOpen(resident.id),
          inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
          residentWorldFilter(viewer),
          residentScopeFilter(viewer) ?? undefined,
          hasAllDomainReach(viewer)
            ? undefined
            : or(held(eq(user.id, viewer.id)), not(held(eq(user.active, true)))),
        ),
      )
      .orderBy(...firstAbout(page, resident.id), asc(workPreparation.doneAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: residentName(row),
      detail: '',
      href: `/residents/${row.id}?tab=integration`,
      since: row.since,
    }))
  },

  // The client has done their part and the next move is the coach's: said yes
  // to a proposal, applied on their own, or does not want to go on.
  clientMoves: async (viewer, _now, page) => {
    const stopped = exists(
      db
        .select({ id: trialCheckIn.id })
        .from(trialCheckIn)
        .where(
          and(
            eq(trialCheckIn.applicationId, opportunityApplication.id),
            eq(trialCheckIn.wantsToContinue, 'NO'),
          ),
        ),
    )
    const rows = await db
      .select({
        total: totalRows,
        id: opportunityApplication.id,
        opportunityId: opportunity.id,
        title: opportunity.title,
        ...NAME,
        stage: opportunityApplication.stage,
        since: opportunityApplication.updatedAt,
      })
      .from(opportunityApplication)
      .innerJoin(opportunity, eq(opportunity.id, opportunityApplication.opportunityId))
      .innerJoin(resident, eq(resident.id, opportunityApplication.residentId))
      .where(
        and(
          inArray(opportunity.kind, boardKinds(viewer)),
          residentWorldFilter(viewer),
          or(
            and(
              eq(opportunityApplication.createdBy, 'STAFF'),
              eq(opportunityApplication.stage, 'INTERESTED'),
              eq(opportunityApplication.residentAnswer, 'ACCEPTED'),
            ),
            and(
              eq(opportunityApplication.createdBy, 'RESIDENT'),
              eq(opportunityApplication.stage, 'APPLIED'),
              isNull(opportunityApplication.supportedByUserId),
            ),
            and(eq(opportunityApplication.stage, 'STARTED'), stopped),
          ),
        ),
      )
      .orderBy(
        ...firstAbout(page, opportunityApplication.residentId),
        asc(opportunityApplication.updatedAt),
      )
      .limit(page.limit)
    const said = { INTERESTED: 'hat Ja gesagt', APPLIED: 'hat sich selbst beworben' } as const
    return queueOf(rows, (row) => ({
      id: row.id,
      label: residentName(row),
      detail: `${said[row.stage as keyof typeof said] ?? 'möchte nicht weitermachen'} · ${row.title}`,
      href: `/opportunities/${row.opportunityId}`,
      since: row.since,
    }))
  },

  // Taken on by this colleague (or by one who has left) and quiet since.
  quiet: async (viewer, now, page) => {
    const rows = await db
      .select({
        total: totalRows,
        id: opportunityApplication.id,
        opportunityId: opportunity.id,
        title: opportunity.title,
        ...NAME,
        stage: opportunityApplication.stage,
        stageChangedAt: opportunityApplication.stageChangedAt,
        createdBy: opportunityApplication.createdBy,
      })
      .from(opportunityApplication)
      .innerJoin(opportunity, eq(opportunity.id, opportunityApplication.opportunityId))
      .innerJoin(resident, eq(resident.id, opportunityApplication.residentId))
      .innerJoin(user, eq(user.id, opportunityApplication.supportedByUserId))
      .where(
        and(
          inArray(opportunity.kind, boardKinds(viewer)),
          inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
          residentWorldFilter(viewer),
          hasAllDomainReach(viewer)
            ? undefined
            : or(eq(user.id, viewer.id), eq(user.active, false)),
          or(
            ...quietSpans(now).map(({ stage, from, to }) =>
              and(
                eq(opportunityApplication.stage, stage),
                lte(opportunityApplication.stageChangedAt, to),
                from ? gte(opportunityApplication.stageChangedAt, from) : undefined,
              ),
            ),
          ),
          // A client's yes to a proposal is already listed under `clientMoves`.
          or(
            ne(opportunityApplication.createdBy, 'STAFF'),
            ne(opportunityApplication.stage, 'INTERESTED'),
            isNull(opportunityApplication.residentAnswer),
            ne(opportunityApplication.residentAnswer, 'ACCEPTED'),
          ),
        ),
      )
      .orderBy(
        ...firstAbout(page, opportunityApplication.residentId),
        asc(opportunityApplication.stageChangedAt),
      )
      .limit(page.limit)
    return queueOf(rows, (row) => {
      const quiet = goneQuiet(row, now)
      const unanswered = row.createdBy === 'STAFF' && row.stage === 'INTERESTED'
      return {
        id: row.id,
        label: residentName(row),
        detail: `${unanswered ? 'Vorschlag noch ohne Antwort' : (quiet?.question ?? '')} · ${row.title}`,
        href: `/opportunities/${row.opportunityId}`,
        since: quiet?.since ?? row.stageChangedAt,
      }
    })
  },

  // Brought by a client or a partner. A colleague's own unfinished draft is not
  // somebody waiting.
  drafts: async (viewer, _now, page) => {
    const from = (table: typeof clientFoundListing | typeof partnerListing) =>
      exists(db.select({ id: table.id }).from(table).where(eq(table.opportunityId, opportunity.id)))
    const rows = await db
      .select({
        total: totalRows,
        id: opportunity.id,
        title: opportunity.title,
        organisation: opportunity.organisation,
        since: opportunity.createdAt,
      })
      .from(opportunity)
      .where(
        and(
          eq(opportunity.status, 'DRAFT'),
          inArray(opportunity.kind, boardKinds(viewer)),
          opportunityWorldFilter(viewer),
          or(from(clientFoundListing), from(partnerListing)),
        ),
      )
      .orderBy(asc(opportunity.createdAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: row.title,
      detail: row.organisation,
      href: `/opportunities/${row.id}`,
      since: row.since,
    }))
  },

  // One line for all of them: a list to go through once, not a person each.
  leads: async (viewer) => {
    const { rows, suiting } = await leadQueue(viewer, 1)
    if (suiting === 0) return NO_QUEUE
    return {
      rows: [
        {
          id: 'suiting',
          label: suiting === 1 ? 'Eine passende Stelle' : `${suiting} passende Stellen`,
          detail: rows[0].title,
          href: '/opportunities/suggestions',
          since: rows[0].createdAt,
        },
      ],
      total: 1,
    }
  },

  tandems: async (viewer, now, page) =>
    cutTo(
      page,
      attentionOf(await loadCoordination(viewer), now).map((item) => ({
        id: item.id,
        label: item.name,
        detail: ATTENTION_LABELS[item.kind],
        href: `/tandems?open=${item.id}#${item.id}`,
        since: item.since,
      })),
    ),

  complaints: async (viewer, _now, page) => {
    const rows = await db
      .select({ total: totalRows, id: complaint.id, since: complaint.createdAt })
      .from(complaint)
      .where(and(eq(complaint.status, 'OPEN'), eq(complaint.isSimulated, viewerWorld(viewer))))
      .orderBy(asc(complaint.createdAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: 'Beschwerde',
      detail: formatZurichDateTime(row.since),
      href: '/complaints',
      since: row.since,
    }))
  },

  moves: async (viewer, _now, page) => {
    const rows = await db
      .select({
        total: totalRows,
        id: transferRequest.id,
        ...NAME,
        since: transferRequest.updatedAt,
      })
      .from(transferRequest)
      .innerJoin(resident, eq(resident.id, transferRequest.residentId))
      .where(and(eq(transferRequest.status, 'APPROVED'), residentWorldFilter(viewer)))
      .orderBy(...firstAbout(page, transferRequest.residentId), asc(transferRequest.updatedAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: residentName(row),
      href: `/transfer-requests/complete?request=${row.id}`,
      since: row.since,
    }))
  },

  inspections: async (viewer, _now, page) => {
    const rows = await db
      .select({
        total: totalRows,
        id: inspection.id,
        kind: inspection.kind,
        unit: housingUnit.code,
        since: inspection.createdAt,
      })
      .from(inspection)
      .innerJoin(housingUnit, eq(housingUnit.id, inspection.housingUnitId))
      .where(
        and(eq(inspection.status, 'TO_SCHEDULE'), unitIdInWorld(viewer, inspection.housingUnitId)),
      )
      .orderBy(asc(inspection.createdAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: row.unit,
      detail: INSPECTION_KIND_LABELS[row.kind],
      href: `/inspections/${row.id}`,
      since: row.since,
    }))
  },

  // Nobody who still works here holds a seat for them.
  withoutTeam: async (viewer, _now, page) => {
    const rows = await db
      .select({ total: totalRows, id: resident.id, ...NAME, since: resident.createdAt })
      .from(resident)
      .where(
        and(
          inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
          eq(resident.isPlaceholder, false),
          residentWorldFilter(viewer),
          residentScopeFilter(viewer) ?? undefined,
          notExists(
            db
              .select({ id: careAssignment.id })
              .from(careAssignment)
              .innerJoin(user, eq(user.id, careAssignment.staffId))
              .where(and(eq(careAssignment.residentId, resident.id), eq(user.active, true))),
          ),
        ),
      )
      .orderBy(...firstAbout(page, resident.id), asc(resident.createdAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: residentName(row),
      href: `/residents/${row.id}?tab=overview`,
      since: row.since,
    }))
  },

  suggestions: async (viewer, _now, page) => {
    const rows = await db
      .select({
        total: totalRows,
        id: activity.id,
        title: activity.title,
        since: activity.createdAt,
      })
      .from(activity)
      .where(
        and(
          eq(activity.status, 'DRAFT'),
          isNotNull(activity.suggestedByResidentId),
          residentIdInWorld(viewer, activity.suggestedByResidentId),
        ),
      )
      .orderBy(asc(activity.createdAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: row.title,
      href: `/activities/${row.id}/edit`,
      since: row.since,
    }))
  },

  reportedPosts: async (viewer, _now, page) => {
    const rows = await db
      .select({
        total: totalRows,
        id: marketplaceReport.id,
        title: marketplacePost.title,
        since: marketplaceReport.createdAt,
      })
      .from(marketplaceReport)
      .innerJoin(marketplacePost, eq(marketplacePost.id, marketplaceReport.postId))
      .where(
        and(
          isNull(marketplaceReport.resolvedAt),
          residentIdInWorld(viewer, marketplacePost.postedById),
        ),
      )
      .orderBy(asc(marketplaceReport.createdAt))
      .limit(page.limit)
    return queueOf(rows, (row) => ({
      id: row.id,
      label: row.title,
      href: '/marketplace',
      since: row.since,
    }))
  },
}

/** Every kind of theirs, the longest wait first within each, and how many of each. */
export async function loadTeamTasks(
  viewer: TeamTaskViewer,
  now: Date = new Date(),
  page: QueuePage = { limit: DESK_QUEUE },
): Promise<Queue<TeamTask> & { totals: Partial<Record<TeamTaskKind, number>> }> {
  const lists = await Promise.all(
    teamTaskKindsFor(viewer).map(async (kind) => ({
      kind,
      ...(await LOADERS[kind](viewer, now, page)),
    })),
  )
  return {
    rows: lists.flatMap(({ kind, rows }) => rows.map((row) => ({ ...row, kind }))),
    total: lists.reduce((sum, { total }) => sum + total, 0),
    totals: Object.fromEntries(lists.map(({ kind, total }) => [kind, total])),
  }
}
