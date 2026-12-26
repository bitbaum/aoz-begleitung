/**
 * Writes the simulated world: first the FOUNDATION (flats, rooms, people,
 * placements, the demo personas and their caseloads), then the core LIFE in it
 * (conflicts on the ladder, chores, house events, learning, check-ins).
 *
 * The one rule: only rows with `isSimulated = true`, or children of them, are
 * ever written. Before a top-level row is upserted by its code, the existing
 * row with that code must itself be simulated — otherwise the run aborts
 * before writing anything (`assertNoRealCollisions`). Children use
 * deterministic ids, so a re-run adds nothing twice and only moves the dated
 * rows along with today.
 */
import { and, eq, inArray } from 'drizzle-orm'
import {
  agreementParty,
  careAssignment,
  conflictAgreement,
  eventRsvp,
  houseEvent,
  householdTask,
  housingUnit,
  incident,
  incidentInvolvement,
  learningRecord,
  placement,
  placementSpot,
  portalTourDismissal,
  resident,
  satisfactionCheckIn,
  staffRole,
  staffUnit,
  tandemVolunteer,
  taskCompletion,
  transferRequest,
  user,
} from '@/lib/db'
import { getCheckInInterval } from '@/lib/config/checkin-intervals'
import type { StaffRole } from '@/lib/auth/role-policy'
import { GERMAN_LANGUAGE_CODE } from '@/lib/config/learning'
import { STAFF_ROLE_CARE_DOMAIN } from '@/lib/config/care'
import {
  DEMO_PERSONAS,
  personaByKey,
  personaCode,
  type DemoPersona,
} from '@/lib/simulation/personas'
import { daysFrom, simId, type Rng, type SimulationContext, type SimulationDb } from './context'
import type { WorldPlan } from './world'

/**
 * Staff personas the database can hold. Every role of DEMO_PERSONAS is in the
 * StaffRole enum now (INSPEKTION, TANDEM included); the filter stays so a
 * persona added before its role reaches the database is skipped, not fatal.
 */
export function seedablePersonas(knownRoles: readonly string[] = staffRole.enumValues): {
  seedable: DemoPersona[]
  skipped: DemoPersona[]
} {
  const staff = DEMO_PERSONAS.filter((persona) => persona.side === 'staff')
  return {
    seedable: staff.filter((persona) => persona.role && knownRoles.includes(persona.role)),
    skipped: staff.filter((persona) => !persona.role || !knownRoles.includes(persona.role)),
  }
}

/**
 * Refuse to run when any code the plan would write already belongs to a REAL
 * row, or to a simulated row under a different id (a half-reset world).
 */
export async function assertNoRealCollisions(
  db: SimulationDb,
  plan: WorldPlan,
  personas: readonly DemoPersona[],
  /** The simulated tandem volunteers' ids and emails (`community.ts plannedVolunteerKeys`). */
  volunteers: readonly { id: string; email: string }[] = [],
): Promise<void> {
  const problems: string[] = []
  const unitCodes = plan.units.map((unit) => unit.code)
  const units = await db
    .select({ id: housingUnit.id, code: housingUnit.code, isSimulated: housingUnit.isSimulated })
    .from(housingUnit)
    .where(inArray(housingUnit.code, unitCodes))
  for (const row of units) {
    const planned = plan.units.find((unit) => unit.code === row.code)
    if (!row.isSimulated) problems.push(`HousingUnit ${row.code} is REAL`)
    else if (planned && planned.id !== row.id)
      problems.push(`HousingUnit ${row.code} has id ${row.id}`)
  }
  const residentCodes = plan.residents.map((person) => person.code)
  const residents = await db
    .select({ id: resident.id, code: resident.code, isSimulated: resident.isSimulated })
    .from(resident)
    .where(inArray(resident.code, residentCodes))
  for (const row of residents) {
    const planned = plan.residents.find((person) => person.code === row.code)
    if (!row.isSimulated) problems.push(`Resident ${row.code} is REAL`)
    else if (planned && planned.id !== row.id)
      problems.push(`Resident ${row.code} has id ${row.id}`)
  }
  const staffCodes = personas.map((persona) => personaCode(persona))
  if (staffCodes.length > 0) {
    const staff = await db
      .select({ id: user.id, code: user.code, isSimulated: user.isSimulated })
      .from(user)
      .where(inArray(user.code, staffCodes))
    for (const row of staff) {
      if (!row.isSimulated) problems.push(`User ${row.code} is REAL`)
      else if (row.id !== simId('staff', personaKeyOf(row.code, personas))) {
        problems.push(`User ${row.code} has id ${row.id}`)
      }
    }
  }
  if (volunteers.length > 0) {
    // `TandemVolunteer_email_key` is unique: a real registration on a planned
    // address must stop the run, not be silently skipped by onConflictDoNothing.
    const rows = await db
      .select({
        id: tandemVolunteer.id,
        email: tandemVolunteer.email,
        isSimulated: tandemVolunteer.isSimulated,
      })
      .from(tandemVolunteer)
      .where(
        inArray(
          tandemVolunteer.email,
          volunteers.map((v) => v.email),
        ),
      )
    for (const row of rows) {
      const planned = volunteers.find((v) => v.email === row.email)
      if (!row.isSimulated) problems.push(`TandemVolunteer ${row.email} is REAL`)
      else if (planned && planned.id !== row.id)
        problems.push(`TandemVolunteer ${row.email} has id ${row.id}`)
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `Refusing to seed: ${problems.join('; ')}. Real rows are never touched; ` +
        'for a half-reset simulated world run `--reset --yes` first.',
    )
  }
}

function personaKeyOf(code: string, personas: readonly DemoPersona[]): string {
  return personas.find((persona) => personaCode(persona) === code)?.key ?? code
}

/** Some households have named their home, most have not — as in real life. */
const HOME_NAMES = ['Sonnenblick', 'Zum Kirschbaum', 'Casa Harmonie', 'Morgenrot', 'Die Bunte']
function homeName(unitKey: string): string | null {
  const index = Number(unitKey.slice(-2)) - 1
  return index % 3 === 0
    ? (HOME_NAMES[(unitKey.charCodeAt(unitKey.length - 3) + index) % 5] ?? null)
    : null
}

/**
 * The rest of the invented team. Nobody signs in as them: they hold the cases
 * the personas do not, because one reference person cannot look after 120.
 */
export const SIMULATED_COLLEAGUES: readonly DemoPersona[] = (
  [
    ['Andrea Vogt', 'BETREUUNG'],
    ['Reto Zimmermann', 'BETREUUNG'],
    ['Milena Kovac', 'BETREUUNG'],
    ['Thomas Egli', 'SOZIALARBEIT'],
    ['Jasmin Roth', 'SOZIALARBEIT'],
    ['Fabian Lang', 'SOZIALARBEIT'],
  ] as const
).map(([name, role], index) => ({
  key: `kollegium-${index + 1}`,
  side: 'staff',
  label: '',
  description: '',
  name,
  role,
  scope: 'OWN_DOMAIN',
}))

/** The newest arrivals nobody looks after yet, so assigning can be shown. */
const WITHOUT_TEAM = 2

export interface Foundation {
  staffByPersona: Map<string, string>
  placementByResident: Map<string, string>
}

/** Flats, rooms, people, placements, personas, their units and caseloads. */
export async function writeFoundation(
  db: SimulationDb,
  rng: Rng,
  plan: WorldPlan,
  personas: readonly DemoPersona[],
  now: Date,
): Promise<Foundation> {
  for (const unit of plan.units) {
    const values = {
      id: unit.id,
      code: unit.code,
      address: unit.address,
      buildingCode: unit.buildingCode,
      nickname: homeName(unit.key),
      totalBeds: unit.beds,
      totalRooms: unit.rooms,
      sharedRooms: unit.spots.filter((spot) => spot.type === 'BED').length / 2,
      privateRooms: unit.spots.filter((spot) => spot.type === 'PRIVATE_ROOM').length,
      sharedBathrooms: unit.rooms > 3 ? 2 : 1,
      privateBathrooms: 0,
      groundFloor: unit.groundFloor,
      elevator: unit.elevator,
      quietHours: '22:00–07:00',
      notes: 'Simulierte Liegenschaft (Demo). Keine echte Adresse.',
      isSimulated: true,
    }
    await db
      .insert(housingUnit)
      .values(values)
      .onConflictDoUpdate({ target: housingUnit.id, set: values })
    for (const spot of unit.spots) {
      await db
        .insert(placementSpot)
        .values({
          id: spot.id,
          housingUnitId: unit.id,
          code: spot.code,
          label: spot.label,
          type: spot.type,
          parentSpotId: spot.parentId,
          floor: unit.floor,
          status: 'AVAILABLE',
        })
        .onConflictDoUpdate({
          target: placementSpot.id,
          set: { type: spot.type, label: spot.label },
        })
    }
  }

  for (const [index, person] of plan.residents.entries()) {
    const home = plan.placements.find((row) => row.residentId === person.id)
    const placed = home !== undefined
    // Known for a few days before moving in; whoever waits has waited up to
    // three weeks. Otherwise everybody would have arrived when the seed ran.
    const knownForDays = home ? home.daysAgo + 2 + (index % 5) : 2 + ((index * 3) % 20)
    const values = {
      id: person.id,
      createdAt: daysFrom(now, -knownForDays),
      code: person.code,
      displayName: person.displayName,
      ageRange: person.ageRange,
      gender: person.gender,
      familyStatus: person.familyStatus,
      sleepSchedule: person.sleepSchedule,
      noiseTolerance: person.noiseTolerance,
      cleanlinessPractice: person.cleanlinessPractice,
      socialStyle: person.socialStyle,
      languages: person.languages,
      smokingStatus: person.smokingStatus,
      mobilityNeeds: 'NONE' as const,
      privacyNeed: person.privacyNeed,
      supportLevel: person.supportLevel,
      status: placed ? ('PLACED' as const) : ('ACTIVE' as const),
      isPlaceholder: false,
      isSimulated: true,
      notes: `Simulierte Person (Demo), Herkunft: ${person.country}.`,
    }
    await db
      .insert(resident)
      .values(values)
      .onConflictDoUpdate({ target: resident.id, set: values })
  }

  const placementByResident = new Map<string, string>()
  for (const row of plan.placements) {
    await db
      .insert(placement)
      .values({
        id: row.id,
        residentId: row.residentId,
        housingUnitId: row.unitId,
        spotId: row.spotId,
        startDate: daysFrom(now, -row.daysAgo),
        status: 'ACTIVE',
        compatibilityScore: rng.int(55, 92),
      })
      .onConflictDoNothing()
    await db
      .update(placementSpot)
      .set({ status: 'OCCUPIED' })
      .where(eq(placementSpot.id, row.spotId))
    placementByResident.set(row.residentId, row.id)
  }
  for (const unit of plan.units) {
    const occupied = plan.placements.filter((row) => row.unitId === unit.id).length
    await db
      .update(housingUnit)
      .set({ status: occupied >= unit.beds ? 'FULL' : 'AVAILABLE' })
      .where(and(eq(housingUnit.id, unit.id), eq(housingUnit.isSimulated, true)))
  }

  // Personas: their normal role's permissions, and — through ASSIGNED_UNITS on
  // every simulated flat — kept inside the simulated world wherever the site
  // filter applies.
  const staffByPersona = new Map<string, string>()
  for (const persona of [...personas, ...SIMULATED_COLLEAGUES]) {
    const id = simId('staff', persona.key)
    const values = {
      id,
      code: personaCode(persona),
      name: persona.name,
      role: persona.role as StaffRole,
      scope: persona.scope ?? ('OWN_DOMAIN' as const),
      isSystemAdmin: persona.isSystemAdmin ?? false,
      siteAccess: 'ASSIGNED_UNITS' as const,
      active: true,
      isSimulated: true,
    }
    await db.insert(user).values(values).onConflictDoUpdate({ target: user.id, set: values })
    if (personas.includes(persona)) staffByPersona.set(persona.key, id)
    for (const unit of plan.units) {
      await db
        .insert(staffUnit)
        .values({ id: simId('su', persona.key, unit.key), staffId: id, housingUnitId: unit.id })
        .onConflictDoNothing()
    }
  }

  // Caseloads: each care persona holds its domain's seat on 20–30 people, so
  // every desk opens on real-looking work. One seat per (resident, domain).
  const people = plan.residents.map((person) => person.id)
  for (const persona of personas) {
    const domain = STAFF_ROLE_CARE_DOMAIN[persona.role as StaffRole]
    if (!domain || persona.scope === 'ALL_DOMAINS') continue
    const staffId = staffByPersona.get(persona.key)!
    const caseload = rng.sample(people, rng.int(20, 30))
    const client = plan.residents.find((person) => person.persona)
    if (client && !caseload.includes(client.id)) caseload.push(client.id)
    for (const residentId of caseload) {
      await db
        .insert(careAssignment)
        .values({ id: simId('care', domain, residentId), residentId, staffId, role: domain })
        .onConflictDoNothing()
    }
  }

  // Whoever is on no persona's list belongs to a colleague, except the newest.
  const assigned = new Set(
    (
      await db
        .select({ residentId: careAssignment.residentId })
        .from(careAssignment)
        .where(inArray(careAssignment.residentId, people))
    ).map((row) => row.residentId),
  )
  const newest = people.filter((id) => !assigned.has(id)).slice(-WITHOUT_TEAM)
  for (const domain of ['HOUSING', 'SOCIAL'] as const) {
    const colleagues = SIMULATED_COLLEAGUES.filter(
      ({ role }) => STAFF_ROLE_CARE_DOMAIN[role as StaffRole] === domain,
    )
    for (const [index, residentId] of people.entries()) {
      if (newest.includes(residentId)) continue
      const colleague = colleagues[index % colleagues.length]
      await db
        .insert(careAssignment)
        .values({
          id: simId('care', domain, residentId),
          residentId,
          staffId: simId('staff', colleague.key),
          role: domain,
        })
        .onConflictDoNothing()
    }
  }

  return { staffByPersona, placementByResident }
}

const LADDER = [
  'REPORTED',
  'SELF_RESOLUTION',
  'PEER_MEDIATION',
  'STAFF_MEDIATION',
  'FORMAL_MEASURE',
  'CLOSED',
] as const

const CONFLICTS = [
  {
    type: 'NOISE_COMPLAINT' as const,
    description: 'Laute Musik nach 22 Uhr, mehrfach an Wochentagen.',
    terms: 'Musik nach 22 Uhr nur mit Kopfhörern; Sonntag ganz ruhig.',
  },
  {
    type: 'CLEANLINESS_DISPUTE' as const,
    description: 'Geschirr bleibt in der gemeinsamen Küche über Nacht stehen.',
    terms: 'Geschirr wird am selben Abend abgewaschen; Ämtliplan gilt für alle.',
  },
  {
    type: 'SCHEDULE_CONFLICT' as const,
    description: 'Streit um die Badezimmerzeiten am Morgen.',
    terms: 'Feste Zeitfenster am Morgen, an der Badezimmertür ausgehängt.',
  },
  {
    type: 'SPACE_DISPUTE' as const,
    description: 'Vorräte im Kühlschrank werden ohne Absprache gebraucht.',
    terms: 'Jede Person bekommt ein beschriftetes Fach im Kühlschrank.',
  },
] as const

const CHORES = [
  { title: 'Badezimmer putzen', category: 'CLEANING' as const, minutes: 30 },
  { title: 'Küche reinigen', category: 'CLEANING' as const, minutes: 25 },
  { title: 'Abfall und Recycling', category: 'TRASH' as const, minutes: 10 },
] as const

const EVENTS = [
  {
    title: 'Hausversammlung',
    category: 'HOUSE_MEETING' as const,
    description: 'Ämtliplan, Ruhezeiten und Anliegen aus dem Haus.',
  },
  {
    title: 'Gemeinsames Znacht',
    category: 'SOCIAL' as const,
    description: 'Alle bringen etwas mit — Gerichte aus vielen Ländern.',
  },
  {
    title: 'Velo-Flickkurs',
    category: 'SUPPORT' as const,
    description: 'Freiwillige zeigen, wie man einen Platten flickt.',
  },
] as const

/**
 * How long ago each rung's conflict was reported, then the ones settled before
 * that: fewer lately than in the months before, as it should go.
 */
const LADDER_DAYS_AGO = [3, 9, 19, 34, 100, 108, 52] as const
const SETTLED_DAYS_AGO = [98, 113, 121, 134, 142, 155, 163] as const

/** What two people waiting for another room wrote. */
const TRANSFERS = [
  {
    reason: 'Ich arbeite in der Nacht und schlafe am Tag. Ein ruhigeres Zimmer würde mir helfen.',
    status: 'PENDING' as const,
  },
  {
    reason: 'Mein Kurs ist in Oerlikon. Ich brauche heute eine Stunde für den Weg.',
    status: 'APPROVED' as const,
  },
] as const

const CEFR = ['A1', 'A2', 'B1', 'B2'] as const

/** The core life of the world: the conflict ladder, chores, events, learning, check-ins. */
export async function simulateCore(ctx: SimulationContext): Promise<void> {
  const { db, rng, now } = ctx
  const betreuung = ctx.staffByPersona.get('betreuung') ?? null
  const jobcoach = ctx.staffByPersona.get('jobcoach') ?? null
  const volunteering = ctx.staffByPersona.get('freiwilligenarbeit') ?? null
  const shared = ctx.units.filter((unit) => unit.residentIds.length >= 2)

  // Conflicts: one per rung of the ladder, a second open one, and those settled earlier.
  const stages = [
    ...LADDER,
    'PEER_MEDIATION' as const,
    ...SETTLED_DAYS_AGO.map(() => 'CLOSED' as const),
  ]
  const daysAgo = [...LADDER_DAYS_AGO, ...SETTLED_DAYS_AGO]
  for (const [index, stage] of stages.entries()) {
    const unit = shared[(index * 4) % shared.length]
    if (!unit) break
    const conflict = CONFLICTS[index % CONFLICTS.length]
    const [first, second] = rng.sample(unit.residentIds, 2)
    const id = simId('inc', index + 1)
    const reportedAt = daysFrom(now, -daysAgo[index])
    const closed = stage === 'CLOSED'
    const incidentValues = {
      housingUnitId: unit.id,
      placementId: ctx.placementByResident.get(first) ?? null,
      reportedById: first,
      subjectId: second,
      date: reportedAt,
      createdAt: reportedAt,
      category: 'INTERPERSONAL' as const,
      type: conflict.type,
      severity:
        stage === 'FORMAL_MEASURE' ? ('HIGH' as const) : rng.pick(['LOW', 'MEDIUM'] as const),
      description: conflict.description,
      resolutionStage: stage,
      stageEnteredAt: daysFrom(reportedAt, 2),
      resolvedAt: closed ? daysFrom(reportedAt, 14) : null,
      resolution: closed ? 'Vereinbarung eingehalten, Thema an der Hausversammlung geklärt.' : null,
      nextFollowUpDate: closed ? null : daysFrom(now, rng.int(-3, 10)),
      followUpPriority: closed ? null : ('NORMAL' as const),
    }
    await db
      .insert(incident)
      .values({ id, ...incidentValues })
      // The world is relative to today, so a later seed moves it along.
      .onConflictDoUpdate({ target: incident.id, set: incidentValues })
    for (const residentId of [first, second]) {
      await db
        .insert(incidentInvolvement)
        .values({ id: simId('inv', index + 1, residentId), incidentId: id, residentId })
        .onConflictDoNothing()
    }
    if (LADDER.indexOf(stage) >= LADDER.indexOf('PEER_MEDIATION')) {
      const agreementId = simId('agr', index + 1)
      await db
        .insert(conflictAgreement)
        .values({
          id: agreementId,
          incidentId: id,
          terms: conflict.terms,
          mediatorName: stage === 'PEER_MEDIATION' ? 'Hausvertretung' : 'Betreuung',
          reviewDate: daysFrom(now, closed ? -5 : 14),
          status: closed ? 'HELD' : stage === 'FORMAL_MEASURE' ? 'BROKEN' : 'ACCEPTED',
          reviewedAt: closed ? daysFrom(now, -5) : null,
        })
        .onConflictDoNothing()
      for (const residentId of [first, second]) {
        await db
          .insert(agreementParty)
          .values({
            id: simId('agp', index + 1, residentId),
            agreementId,
            residentId,
            acceptedAt: daysFrom(reportedAt, 7),
          })
          .onConflictDoNothing()
      }
    }
  }
  ctx.log(`core: ${stages.length} conflicts on the ladder`)

  // Chores and the last few completions in every lived-in flat.
  for (const unit of ctx.units.filter((u) => u.residentIds.length > 0)) {
    for (const [index, chore] of CHORES.entries()) {
      const taskId = simId('task', unit.key, index + 1)
      await db
        .insert(householdTask)
        .values({
          id: taskId,
          housingUnitId: unit.id,
          title: chore.title,
          category: chore.category,
          taskType: 'RECURRING_SCHEDULED',
          scheduleHuman: 'Wöchentlich, im Turnus',
          estimatedMinutes: chore.minutes,
          rotationResidentIds: unit.residentIds,
          // The column holds the author's NAME, as `/api/chores` writes it.
          createdByStaff: betreuung ? personaByKey('betreuung')?.name : null,
        })
        .onConflictDoNothing()
      for (let week = 1; week <= rng.int(1, 3); week++) {
        await db
          .insert(taskCompletion)
          .values({
            id: simId('done', unit.key, index + 1, week),
            taskId,
            completedById: unit.residentIds[(week + index) % unit.residentIds.length],
            completedAt: daysFrom(now, -7 * week + rng.int(0, 2)),
            durationMinutes: chore.minutes,
          })
          .onConflictDoNothing()
      }
    }
  }

  // House events: one past and one upcoming per building.
  const byBuilding = new Map<string, SimulationContext['units'][number]>()
  for (const unit of ctx.units)
    if (!byBuilding.has(unit.buildingKey)) byBuilding.set(unit.buildingKey, unit)
  for (const [building, [buildingKey, unit]] of [...byBuilding].entries()) {
    const neighbours = ctx.units
      .filter((row) => row.buildingKey === buildingKey)
      .flatMap((row) => row.residentIds)
    for (const [index, offset] of [-10, rng.int(3, 20)].entries()) {
      const template = EVENTS[(index + building) % EVENTS.length]
      const startsAt = daysFrom(now, offset)
      startsAt.setUTCHours(17, 0, 0, 0)
      const eventId = simId('evt', buildingKey, index + 1)
      const event = {
        housingUnitId: unit.id,
        title: template.title,
        description: template.description,
        category: template.category,
        location: 'Gemeinschaftsraum',
        startsAt,
        endsAt: new Date(startsAt.getTime() + 2 * 60 * 60 * 1000),
        createdByStaffId: template.category === 'SOCIAL' ? volunteering : betreuung,
      }
      await db
        .insert(houseEvent)
        .values({ id: eventId, ...event })
        .onConflictDoUpdate({ target: houseEvent.id, set: event })
      for (const [n, residentId] of neighbours.entries()) {
        if (n % 5 > 2) continue
        await db
          .insert(eventRsvp)
          .values({ id: simId('rsvp', buildingKey, index + 1, residentId), eventId, residentId })
          .onConflictDoNothing()
      }
    }
  }

  // Learning: a German level for most people, a course or work step for some.
  for (const [n, residentId] of ctx.residentIds.entries()) {
    if (n % 12 !== 11) {
      await db
        .insert(learningRecord)
        .values({
          id: simId('learn', residentId, 'de'),
          residentId,
          kind: 'LANGUAGE_TEST',
          title: 'Deutsch-Einstufung',
          status: 'COMPLETED',
          languageCode: GERMAN_LANGUAGE_CODE,
          cefrLevel: rng.pick(CEFR),
          completedAt: daysFrom(now, -rng.int(10, 300)),
          recordedBy: 'STAFF',
          recordedByUserId: jobcoach,
        })
        .onConflictDoUpdate({
          target: learningRecord.id,
          set: { languageCode: GERMAN_LANGUAGE_CODE },
        })
    }
    if (rng.chance(0.35)) {
      const kind = rng.pick(['COURSE', 'INTERNSHIP', 'EMPLOYMENT', 'VOLUNTEERING'] as const)
      const titles = {
        COURSE: 'Deutschkurs (Abendkurs)',
        INTERNSHIP: 'Schnupperpraktikum Gastronomie',
        EMPLOYMENT: 'Teilzeitstelle Reinigung',
        VOLUNTEERING: 'Mithilfe im Quartiertreff',
      } as const
      await db
        .insert(learningRecord)
        .values({
          id: simId('learn', residentId, 'step'),
          residentId,
          kind,
          title: titles[kind],
          status: rng.pick(['PLANNED', 'IN_PROGRESS', 'COMPLETED'] as const),
          startedAt: daysFrom(now, -rng.int(5, 120)),
          recordedBy: 'STAFF',
          recordedByUserId: kind === 'VOLUNTEERING' ? volunteering : jobcoach,
        })
        // Touched by every seed: a course nobody looked at for weeks is a signal.
        .onConflictDoUpdate({ target: learningRecord.id, set: { updatedAt: now } })
    }
  }

  // Satisfaction check-ins: a team that mostly keeps up. About one person in
  // twelve is a few days late, so «überfällig» marks a case, not everybody.
  const supportLevels = new Map(
    (
      await db
        .select({ id: resident.id, supportLevel: resident.supportLevel })
        .from(resident)
        .where(eq(resident.isSimulated, true))
    ).map((row) => [row.id, row.supportLevel]),
  )
  for (const [residentId, placementId] of ctx.placementByResident) {
    const interval = getCheckInInterval(supportLevels.get(residentId))
    const latest = rng.chance(1 / 12)
      ? interval + rng.int(2, 9)
      : rng.int(1, Math.max(1, interval - 2))
    for (const n of [1, 2]) {
      const createdAt = daysFrom(now, -(n === 1 ? latest : latest + interval))
      // Mostly content, one in eight not: that is whom the check-in is for.
      const rating = () => (rng.chance(1 / 8) ? 2 : rng.int(3, 5))
      const answers = {
        overallSatisfaction: rating(),
        roommateRelations: rating(),
        facilitySatisfaction: rating(),
        safetyFeeling: rng.int(3, 5),
      }
      await db
        .insert(satisfactionCheckIn)
        .values({
          id: simId('chk', residentId, n),
          placementId,
          createdAt,
          checkInType: 'REGULAR',
          ...answers,
          collectedByUserId: betreuung,
        })
        // The world is relative to today, so a later seed moves it along.
        .onConflictDoUpdate({
          target: satisfactionCheckIn.id,
          set: { createdAt, ...answers },
        })
      if (n === 1)
        await db
          .update(placement)
          .set({ satisfactionRating: answers.overallSatisfaction })
          .where(eq(placement.id, placementId))
    }
  }

  // Two people would like another flat; a flat of another building is free.
  const movers = [...ctx.placementByResident.entries()].filter(
    ([residentId]) => residentId !== ctx.clientPersonaResidentId,
  )
  const free = ctx.units.filter((unit) => unit.residentIds.length > 0).slice(-TRANSFERS.length)
  for (const [index, transfer] of TRANSFERS.entries()) {
    const mover = movers[index * 9 + 4]
    const target = free[index]
    if (!mover || !target) break
    const decided = transfer.status === 'APPROVED'
    const values = {
      createdAt: daysFrom(now, -(decided ? 12 : 2)),
      residentId: mover[0],
      currentPlacementId: mover[1],
      targetUnitId: decided ? target.id : null,
      reason: transfer.reason,
      status: transfer.status,
      reviewedBy: decided ? (ctx.staffByPersona.get('liegenschaften') ?? null) : null,
      reviewedAt: decided ? daysFrom(now, -5) : null,
    }
    await db
      .insert(transferRequest)
      .values({ id: simId('transfer', index + 1), ...values })
      .onConflictDoUpdate({ target: transferRequest.id, set: values })
  }

  // The client persona has lived here for a while: no welcome tour.
  if (ctx.clientPersonaResidentId)
    await db
      .insert(portalTourDismissal)
      .values({ residentId: ctx.clientPersonaResidentId })
      .onConflictDoNothing()

  ctx.log('core: chores, events, learning, check-ins and moves written')
}
