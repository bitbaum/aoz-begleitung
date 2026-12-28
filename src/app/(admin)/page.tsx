import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { and, eq, gte, inArray, isNull, sql, sum, type SQL } from 'drizzle-orm'
import { ActionDashboard } from '@/components/dashboard/ActionDashboard'
import { getCurrentUser } from '@/lib/auth'
import { CONTRACTOR_ROLE, hasAllDomainReach } from '@/lib/auth/role-policy'
import { CAPACITY_STATUSES } from '@/lib/config/capacity'
import { roleHasCaseload } from '@/lib/config/care'
import { sectionVisible, type DashboardSection } from '@/lib/config/dashboard'
import { LEARNING_PULSE_WINDOW_DAYS } from '@/lib/config/learning'
import { DASHBOARD_LABELS } from '@/lib/constants/labels'
import {
  careAssignment,
  db,
  houseEvent,
  housingUnit,
  learningRecord,
  placement,
  resident,
  user as userTable,
} from '@/lib/db'
import { DESK_QUEUE } from '@/lib/inbox/queue'
import { loadMyDay } from '@/lib/inbox/my-day'
import { loadMySteps } from '@/lib/next/load'
import { varied } from '@/lib/next/steps'
import { prepareStep } from '@/lib/prepared/load'
import {
  residentIdInWorld,
  residentWorldFilter,
  unitWorldFilter,
  userWorldFilter,
} from '@/lib/simulation/world'
import { getDateDaysAgo } from '@/lib/utils'
import {
  dayPartAt,
  formatMeetingTime,
  formatWeekdayDate,
  startOfZurichDay,
  type DayPart,
} from '@/lib/utils/local-time'

export const metadata: Metadata = { title: DASHBOARD_LABELS.pageTitle }

export const dynamic = 'force-dynamic'

/** Which greeting belongs to which part of the day. */
const GREETING_BY_DAY_PART: Record<DayPart, 'greetingMorning' | 'greetingDay' | 'greetingEvening'> =
  {
    morning: 'greetingMorning',
    day: 'greetingDay',
    evening: 'greetingEvening',
  }

const countWhere = (condition: SQL | undefined) =>
  sql<number>`count(*) filter (where ${condition})`.mapWith(Number)

/** The page names the first few; the rest is listed by topic. */
const STEPS_SENT = 10

/** The start page: the work comes from `loadMySteps`, the figures from here. */
export default async function AdminDashboard() {
  const user = await getCurrentUser()
  // An external inspector has no Eingang; their whole product is their visits.
  if (user?.role === CONTRACTOR_ROLE) redirect('/inspections/mine')
  const mine = user ? await loadMySteps(null) : null
  // Only in the moment between a session ending and the login page.
  if (!user || !mine) redirect('/login')

  const { work, due, later } = mine
  const { now, viewer } = work
  const show = (section: DashboardSection) => sectionVisible(viewer, section)
  const reachAll = hasAllDomainReach(viewer)

  const [
    // How many people and units EXIST, not how many need something: otherwise
    // an empty workspace reads as a finished one. Safe for every staff role,
    // all of them hold residents:read.
    residentCount,
    housingUnitCount,
    [capacity],
    // Its own query, because Sozialarbeit reads housing without placements.
    occupiedBeds,
    [learning],
    upcomingEventsCount,
    activeStaffCount,
    neverSignedInStaffCount,
    assignedResidentCount,
    myDay,
  ] = await Promise.all([
    // Every count and list below stays inside the viewer's world: a real
    // colleague never counts an invented client, a /demo persona never a real
    // one. @see lib/simulation/world.ts
    db.$count(resident, residentWorldFilter(user)),
    // Only used to pick the first setup step, which requires housing:write —
    // a subset of the housing:read this section is gated on.
    show('occupancy') || show('matching') ? db.$count(housingUnit, unitWorldFilter(user)) : 0,
    // Free beds are shown to whoever finds rooms, too.
    show('occupancy') || show('matching')
      ? db
          .select({ beds: sum(housingUnit.totalBeds).mapWith(Number) })
          .from(housingUnit)
          .where(and(unitWorldFilter(user), inArray(housingUnit.status, CAPACITY_STATUSES)))
      : [],
    show('occupancy') || show('matching')
      ? db.$count(
          placement,
          and(eq(placement.status, 'ACTIVE'), residentIdInWorld(user, placement.residentId)),
        )
      : 0,
    // What the tile claims to be about: nobody's placeholder profile, and for a
    // specialist only the clients they hold. /learning opens on the same
    // people, so the two figures agree. Somebody with reach over every domain
    // has no seat of their own and sees everybody.
    show('learning')
      ? db
          .select({
            running: countWhere(eq(learningRecord.status, 'IN_PROGRESS')),
            finished: countWhere(
              and(
                eq(learningRecord.status, 'COMPLETED'),
                gte(learningRecord.completedAt, getDateDaysAgo(LEARNING_PULSE_WINDOW_DAYS)),
              ),
            ),
          })
          .from(learningRecord)
          .innerJoin(resident, eq(resident.id, learningRecord.residentId))
          .where(
            and(
              residentWorldFilter(user),
              eq(resident.isPlaceholder, false),
              reachAll
                ? undefined
                : inArray(
                    resident.id,
                    db
                      .select({ id: careAssignment.residentId })
                      .from(careAssignment)
                      .where(eq(careAssignment.staffId, user.id)),
                  ),
            ),
          )
      : [],
    show('events')
      ? db.$count(
          houseEvent,
          and(eq(houseEvent.status, 'PUBLISHED'), gte(houseEvent.startsAt, now)),
        )
      : 0,
    show('team') ? db.$count(userTable, and(eq(userTable.active, true), userWorldFilter(user))) : 0,
    // Provisioned and never used. A staff code that was issued but never
    // signed in with is invisible everywhere else in the product — it is not
    // an error, it is an unfinished handover, and only Leitung can close it.
    show('team')
      ? db.$count(
          userTable,
          and(eq(userTable.active, true), isNull(userTable.lastLoginAt), userWorldFilter(user)),
        )
      : 0,
    // How many clients sit in THIS person's care seat.
    //
    // null for a viewer whose reach is every domain: they have no single seat
    // that can be empty, so "nobody is assigned to you" is not a fact about
    // them. For a specialist it is the difference between a quiet day and an
    // account nobody has connected to a client yet — the global count above
    // cannot tell those apart, and reported the second as the first.
    //
    // Also null for a role that carries no caseload AT ALL. Counting the Liegenschaften lead's
    // care assignments returns 0 like the Freiwilligenarbeit coordinator's, and the two zeros mean opposite
    // things: one is waiting to be assigned, the other runs the buildings and never
    // will be. Asked of the ROLE rather than inferred from the count, because
    // a count cannot tell them apart. @see config/care.ts
    reachAll || !roleHasCaseload(viewer.role)
      ? null
      : db.$count(careAssignment, eq(careAssignment.staffId, user.id)),

    loadMyDay(user, now),
  ])

  return (
    <ActionDashboard
      {...work}
      steps={varied(due, STEPS_SENT)}
      laterSteps={later.slice(0, DESK_QUEUE)}
      prepared={due[0] ? ((await prepareStep(user, due[0].id))?.prepared ?? null) : null}
      residentCount={residentCount}
      housingUnitCount={housingUnitCount}
      assignedResidentCount={assignedResidentCount}
      myDay={myDay.map((entry) => ({
        ...entry,
        at: formatMeetingTime(entry.at),
        isToday: entry.at < startOfZurichDay(new Date(now.getTime() + 86_400_000)),
      }))}
      occupiedBeds={occupiedBeds}
      totalBeds={capacity?.beds ?? 0}
      openMaintenanceCount={work.totals.openMaintenance}
      learningInProgressCount={learning?.running ?? 0}
      learningRecentCompletions={learning?.finished ?? 0}
      upcomingEventsCount={upcomingEventsCount}
      activeStaffCount={activeStaffCount}
      neverSignedInStaffCount={neverSignedInStaffCount}
      greeting={buildGreeting(DASHBOARD_LABELS[GREETING_BY_DAY_PART[dayPartAt(now)]], user)}
      todayLabel={formatWeekdayDate(now)}
    />
  )
}

function buildGreeting(greeting: string, user: Awaited<ReturnType<typeof getCurrentUser>>): string {
  if (!user) return greeting

  const raw = user.name?.trim() || user.email?.split('@')[0]?.trim() || ''
  if (!raw) return greeting

  const cleaned = raw.replace(/[_-]+/g, ' ')
  if (/^admin$/i.test(cleaned)) return greeting

  const firstToken = cleaned.split(/\s+/)[0]
  const pretty = firstToken.charAt(0).toUpperCase() + firstToken.slice(1)

  return `${greeting}, ${pretty}`
}
