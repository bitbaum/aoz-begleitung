import { and, asc, eq, gte, inArray } from 'drizzle-orm'
import type { GoalId } from '@/lib/config/goals'
import { isActiveStage } from '@/lib/opportunities/pipeline'
import { renewalState } from '@/lib/client-facts/policy'
import { listActivities } from '@/lib/data/activities'
import { pendingProposalCount } from '@/lib/data/opportunities'
import {
  appointment,
  careerProfile,
  clientGoal,
  clientPermit,
  db,
  learningRecord,
  opportunity,
  opportunityApplication,
  tandem,
  tandemRequest,
} from '@/lib/db'
import { loadPreparation } from '@/lib/career/preparation'
import { INTERVIEW_QUESTIONS, questionTopic } from '@/lib/config/readiness'
import type { GoalFacts } from './next-step'

export interface ClientGoalRow {
  id: string
  goal: GoalId
  /** The colleague who said they will help. */
  helper: string | null
}

export async function goalsOfClient(residentId: string): Promise<ClientGoalRow[]> {
  const rows = await db.query.clientGoal.findMany({
    where: eq(clientGoal.residentId, residentId),
    columns: { id: true, goal: true },
    with: { takenBy: { columns: { name: true } } },
    orderBy: [asc(clientGoal.createdAt)],
  })
  return rows.map((row) => ({ id: row.id, goal: row.goal, helper: row.takenBy?.name ?? null }))
}

type PlaceKind = typeof opportunity.$inferSelect.kind
const WORK_KINDS: readonly PlaceKind[] = ['EMPLOYMENT', 'INTERNSHIP', 'OCCUPATION_PROGRAMME']
const HELPING_KINDS: readonly PlaceKind[] = ['VOLUNTEERING', 'COMMUNITY_SERVICE']

function permitState(permit: { validUntil: Date | null } | undefined, now: Date) {
  if (!permit) return 'missing'
  const state = renewalState(permit.validUntil, now)
  if (state === 'none') return 'undated'
  return state === 'ok' ? 'fine' : 'expiring'
}

/** What `nextStep` needs to know about the signed-in client, for their own page. */
export async function goalFacts(residentId: string, now: Date): Promise<GoalFacts> {
  const [
    course,
    languageCourses,
    proposals,
    applications,
    career,
    pairs,
    request,
    permit,
    meeting,
    preparation,
  ] = await Promise.all([
    db.query.learningRecord.findFirst({
      where: and(
        eq(learningRecord.residentId, residentId),
        eq(learningRecord.status, 'IN_PROGRESS'),
        eq(learningRecord.category, 'language'),
      ),
      columns: { id: true },
    }),
    listActivities({ publishedOnly: true, category: 'LANGUAGE', activeOn: now, take: 1 }),
    pendingProposalCount(residentId),
    db
      .select({ kind: opportunity.kind, stage: opportunityApplication.stage })
      .from(opportunityApplication)
      .innerJoin(opportunity, eq(opportunity.id, opportunityApplication.opportunityId))
      .where(eq(opportunityApplication.residentId, residentId)),
    db.query.careerProfile.findFirst({
      where: eq(careerProfile.residentId, residentId),
      columns: { residentId: true },
    }),
    db.query.tandem.findMany({
      where: and(eq(tandem.residentId, residentId), inArray(tandem.status, ['PROPOSED', 'ACTIVE'])),
      columns: { status: true },
    }),
    db.query.tandemRequest.findFirst({
      where: and(eq(tandemRequest.residentId, residentId), eq(tandemRequest.status, 'OPEN')),
      columns: { id: true },
    }),
    db.query.clientPermit.findFirst({
      where: eq(clientPermit.residentId, residentId),
      columns: { validUntil: true },
    }),
    db.query.appointment.findFirst({
      where: and(
        eq(appointment.residentId, residentId),
        eq(appointment.domain, 'HOUSING'),
        inArray(appointment.status, ['REQUESTED', 'SCHEDULED']),
        gte(appointment.startsAt, now),
      ),
      columns: { id: true },
    }),
    loadPreparation(residentId),
  ])

  const running = applications.filter((row) => isActiveStage(row.stage))
  const under = (kinds: readonly PlaceKind[]) => running.some((row) => kinds.includes(row.kind))
  return {
    germanRunning: course !== undefined,
    germanOffers: languageCourses.length > 0,
    proposals,
    underWay: {
      work: under(WORK_KINDS),
      training: under(['APPRENTICESHIP']),
      helping: under(HELPING_KINDS),
    },
    hasCareerProfile: career !== undefined,
    interviewPractised: INTERVIEW_QUESTIONS.every((id) =>
      preparation.some((row) => row.topic === questionTopic(id)),
    ),
    tandem: pairs.some((pair) => pair.status === 'ACTIVE')
      ? 'active'
      : pairs.length > 0
        ? 'proposed'
        : request
          ? 'asked'
          : 'none',
    permit: permitState(permit, now),
    housingAppointment: meeting !== undefined,
  }
}
