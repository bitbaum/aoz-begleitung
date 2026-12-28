/**
 * People and places brought together, read from the database. The rule itself
 * is `lib/match/jobs.ts`; `wishMet` is its SQL form for the direction in which
 * there are too many people to load, held to it by `matching.test.ts`.
 *
 * People are listed, never ranked: a coach's own clients first, then by name.
 */
import { and, asc, eq, exists, inArray, notExists, or, sql, type SQL } from 'drizzle-orm'
import { hasPermission, type StaffCapabilities } from '@/lib/auth/role-policy'
import { residentScopeFilter, type SiteCapabilities } from '@/lib/auth/site-access'
import { readCareerProfile } from '@/lib/config/career'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { readTaskShare, TASK_MIX_TASKS, type TaskMix } from '@/lib/config/task-mix'
import {
  careAssignment,
  careerProfile,
  clientNotice,
  db,
  opportunity,
  opportunityApplication,
  resident,
} from '@/lib/db'
import { fitOf, ROLE_MIN_LENGTH, wishesOf, type PlaceFacts, type Wishes } from '@/lib/match/jobs'
import { mailWhatWaits } from '@/lib/notices/client'
import { residentWorldFilter, type WorldViewer } from '@/lib/simulation/world'

export type MatchingStaff = StaffCapabilities & SiteCapabilities & WorldViewer & { id: string }

const PERSON = {
  id: resident.id,
  code: resident.code,
  displayName: resident.displayName,
  profile: careerProfile,
}

/** `fitOf(...) !== null`, in SQL. */
export function wishMet(place: Pick<PlaceFacts, 'title' | 'taskMix'>): SQL {
  const mix = (place.taskMix ?? {}) as TaskMix
  const offered = TASK_MIX_TASKS.filter((task) =>
    ['MAIN', 'ALSO'].includes(readTaskShare(mix[task]) ?? ''),
  )
  const roleNamed = sql`exists (
    select 1 from jsonb_array_elements_text(${careerProfile.goalRoles}) as wanted
    where length(trim(wanted)) >= ${ROLE_MIN_LENGTH}
      and position(lower(trim(wanted)) in ${place.title.toLowerCase()}) > 0
  )`
  if (offered.length === 0) return roleNamed
  const tasks = sql.join(
    offered.map((task) => sql`${task}`),
    sql`, `,
  )
  return or(sql`${careerProfile.goalTasks} ?| array[${tasks}]::text[]`, roleNamed)!
}

/** Clients in care who said what work they want and let their team see it. */
function looking(staff: MatchingStaff): SQL | undefined {
  return and(
    residentWorldFilter(staff),
    residentScopeFilter(staff) ?? undefined,
    inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
    eq(resident.isPlaceholder, false),
    eq(careerProfile.shareWithCoaches, true),
    sql`jsonb_array_length(${careerProfile.goalTasks}) + jsonb_array_length(${careerProfile.goalRoles}) > 0`,
  )
}

const inCareOf = (staffId: string) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(careAssignment)
      .where(and(eq(careAssignment.residentId, resident.id), eq(careAssignment.staffId, staffId))),
  )

const notYetOn = (opportunityId: string) =>
  notExists(
    db
      .select({ one: sql`1` })
      .from(opportunityApplication)
      .where(
        and(
          eq(opportunityApplication.residentId, resident.id),
          eq(opportunityApplication.opportunityId, opportunityId),
        ),
      ),
  )

/** People first who are this colleague's own, then everybody by name. */
const ownThenName = (staff: MatchingStaff) => [
  sql`case when ${inCareOf(staff.id)} then 0 else 1 end`,
  asc(resident.displayName),
  asc(resident.code),
]

export const mayMatch = (staff: StaffCapabilities) =>
  hasPermission(staff, 'opportunities:write') && hasPermission(staff, 'career:read')

/** The people whose own stated wishes a place meets. */
export async function peopleForPlace(
  staff: MatchingStaff,
  place: PlaceFacts & { id: string },
  limit: number,
) {
  if (!mayMatch(staff)) return { people: [], total: 0 }
  const rows = await db
    .select({ ...PERSON, total: sql<number>`count(*) over ()`.mapWith(Number) })
    .from(careerProfile)
    .innerJoin(resident, eq(resident.id, careerProfile.residentId))
    .where(and(looking(staff), wishMet(place), notYetOn(place.id)))
    .orderBy(...ownThenName(staff))
    .limit(limit)
  return {
    people: rows.flatMap(({ profile, total: _total, ...person }) => {
      const fit = fitOf(place, wishesOf(readCareerProfile(profile)))
      return fit ? [{ person, fit }] : []
    }),
    total: rows[0]?.total ?? 0,
  }
}

/** Everybody who said what work they want; with `q`, those whose name or code contains it. */
export async function peopleLooking(staff: MatchingStaff, q: string, limit: number) {
  if (!mayMatch(staff)) return { people: [], total: 0 }
  const wanted = q.toLowerCase()
  const rows = await db
    .select({ ...PERSON, total: sql<number>`count(*) over ()`.mapWith(Number) })
    .from(careerProfile)
    .innerJoin(resident, eq(resident.id, careerProfile.residentId))
    .where(
      and(
        looking(staff),
        wanted
          ? sql`position(${wanted} in lower(coalesce(${resident.displayName}, '') || ' ' || ${resident.code})) > 0`
          : undefined,
      ),
    )
    .orderBy(...ownThenName(staff))
    .limit(limit)
  return {
    people: rows.map(({ profile, total: _total, ...person }) => ({
      person,
      wishes: wishesOf(readCareerProfile(profile)),
    })),
    total: rows[0]?.total ?? 0,
  }
}

/** Enough to know what is wanted here; a coach has far fewer clients. */
const WISHES_READ = 200

/** What this colleague's own clients look for; without any, what people here look for. */
export async function wishesAround(staff: MatchingStaff): Promise<Wishes[]> {
  if (!mayMatch(staff)) return []
  const read = async (own: boolean) =>
    (
      await db
        .select({ profile: careerProfile })
        .from(careerProfile)
        .innerJoin(resident, eq(resident.id, careerProfile.residentId))
        .where(and(looking(staff), own ? inCareOf(staff.id) : undefined))
        .orderBy(asc(resident.id))
        .limit(WISHES_READ)
    ).map(({ profile }) => wishesOf(readCareerProfile(profile)))
  const own = await read(true)
  return own.length > 0 ? own : read(false)
}

/** For each place, how many of this colleague's own clients it would suit. */
export async function ownPeoplePerPlace(
  staff: MatchingStaff,
  places: readonly (PlaceFacts & { id: string })[],
): Promise<Map<string, number>> {
  if (!mayMatch(staff) || places.length === 0) return new Map()
  const [own, threads] = await Promise.all([
    db
      .select(PERSON)
      .from(careerProfile)
      .innerJoin(resident, eq(resident.id, careerProfile.residentId))
      .where(and(looking(staff), inCareOf(staff.id))),
    db
      .select({
        residentId: opportunityApplication.residentId,
        opportunityId: opportunityApplication.opportunityId,
      })
      .from(opportunityApplication)
      .innerJoin(resident, eq(resident.id, opportunityApplication.residentId))
      .where(
        and(
          inArray(
            opportunityApplication.opportunityId,
            places.map(({ id }) => id),
          ),
          residentWorldFilter(staff),
          inCareOf(staff.id),
        ),
      ),
  ])
  const attached = new Set(threads.map((row) => `${row.opportunityId} ${row.residentId}`))
  const wishes = own.map(({ id, profile }) => ({
    id,
    wishes: wishesOf(readCareerProfile(profile)),
  }))
  return new Map(
    places.map((place) => [
      place.id,
      wishes.filter(
        (person) => !attached.has(`${place.id} ${person.id}`) && fitOf(place, person.wishes),
      ).length,
    ]),
  )
}

/**
 * A place went on the board: tell the clients whose wishes it meets. Once per
 * place, whatever is edited or published again. Nobody is told about a place
 * that asks for more German than they have; the board still shows it to them.
 * Their own profile is read for their own benefit, so this does not need the
 * consent that lets the team read it.
 */
export async function tellWhomItSuits(opportunityId: string): Promise<number> {
  const place = await db.query.opportunity.findFirst({
    where: and(eq(opportunity.id, opportunityId), eq(opportunity.status, 'PUBLISHED')),
    columns: {
      id: true,
      title: true,
      taskMix: true,
      germanLevel: true,
      hoursPerWeek: true,
      isSimulated: true,
      takenAt: true,
    },
  })
  if (!place || place.takenAt) return 0
  const rows = await db
    .select({ id: resident.id, profile: careerProfile })
    .from(careerProfile)
    .innerJoin(resident, eq(resident.id, careerProfile.residentId))
    .where(
      and(
        residentWorldFilter(place),
        inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
        eq(resident.isPlaceholder, false),
        wishMet(place),
        notYetOn(place.id),
      ),
    )
  const suited = rows.filter(({ profile }) => {
    const fit = fitOf(place, wishesOf(readCareerProfile(profile)))
    return fit && !fit.germanMissing
  })
  let told = 0
  for (let from = 0; from < suited.length; from += TOLD_AT_ONCE) {
    const added = await db
      .insert(clientNotice)
      .values(
        suited
          .slice(from, from + TOLD_AT_ONCE)
          .map(({ id }) => ({ residentId: id, kind: 'PLACE_FITS' as const, subjectId: place.id })),
      )
      .onConflictDoNothing()
      .returning({ residentId: clientNotice.residentId })
    told += added.length
    for (const { residentId } of added) await mailWhatWaits(residentId)
  }
  return told
}

const TOLD_AT_ONCE = 500
