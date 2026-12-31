/**
 * What moves a person forward in the simulated world: the goals clients chose,
 * the appointments the team has this week, and the client persona writing with
 * their job coach.
 */
import { and, inArray } from 'drizzle-orm'
import { GOALS, type GoalId } from '@/lib/config/goals'
import type { CareRoleId } from '@/lib/config/care'
import type { DirectDesk } from '@/lib/config/message-desks'
import { appointment, careAssignment, clientGoal, message, messageThread } from '@/lib/db'
import { daysFrom, simId, type SimulationContext } from './context'

const PERSONA_OF_SEAT: Record<CareRoleId, string> = {
  HOUSING: 'betreuung',
  SOCIAL: 'sozialarbeit',
  JOB: 'jobcoach',
  VOLUNTEERING: 'freiwilligenarbeit',
}

const PERSONA_GOALS: { goal: GoalId; taken: boolean }[] = [
  { goal: 'WORK', taken: true },
  { goal: 'GERMAN', taken: false },
  { goal: 'PEOPLE', taken: true },
]

/** What the others want, dealt out in turn; the first of each seat wait for somebody. */
const GOAL_SETS: readonly (readonly GoalId[])[] = [
  ['GERMAN', 'WORK'],
  ['OWN_HOME'],
  ['TRAINING', 'PEOPLE'],
  ['PAPERS'],
  ['WORK'],
  ['HELPING', 'GERMAN'],
]
const WAITING_PER_SEAT = 2

/** Hours of the working day in UTC, and what the meeting is about. */
const MEETINGS: Record<
  CareRoleId,
  { day: number; hour: number; title: string; location: string }[]
> = {
  HOUSING: [
    { day: 0, hour: 9, title: 'Hausbesuch', location: 'In der Wohnung' },
    { day: 1, hour: 13, title: 'Gespräch über das Zusammenleben', location: 'Büro' },
  ],
  SOCIAL: [
    { day: 0, hour: 8, title: 'Ausweis verlängern', location: 'Büro' },
    { day: 0, hour: 13, title: 'Brief der Krankenkasse besprechen', location: 'Büro' },
    { day: 2, hour: 9, title: 'Standortgespräch', location: 'Büro' },
  ],
  JOB: [
    { day: 0, hour: 10, title: 'Lebenslauf zusammen schreiben', location: 'Büro' },
    { day: 1, hour: 8, title: 'Bewerbungsgespräch üben', location: 'Büro' },
    { day: 3, hour: 12, title: 'Schnuppertag nachbesprechen', location: 'Telefon' },
  ],
  VOLUNTEERING: [
    { day: 1, hour: 9, title: 'Einsatz kennenlernen', location: 'Quartiertreff' },
    { day: 2, hour: 14, title: 'Erstes Treffen begleiten', location: 'Quartiertreff' },
  ],
}

/** The nth working day from now, at this hour (UTC). */
function workday(now: Date, n: number, hour: number): Date {
  const date = new Date(now)
  date.setUTCHours(hour, 0, 0, 0)
  if (date <= now) date.setUTCDate(date.getUTCDate() + 1)
  for (let left = n; ;) {
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6
    if (!weekend && left-- === 0) return date
    date.setUTCDate(date.getUTCDate() + 1)
  }
}

async function simulateGoals(ctx: SimulationContext, caseload: Map<CareRoleId, string[]>) {
  const rows: (typeof clientGoal.$inferInsert)[] = []
  const add = (residentId: string, goal: GoalId, taken: boolean, daysAgo: number) => {
    const helper = ctx.staffByPersona.get(PERSONA_OF_SEAT[GOALS[goal].seat])
    rows.push({
      id: simId('goal', residentId, goal),
      createdAt: daysFrom(ctx.now, -daysAgo),
      residentId,
      goal,
      takenById: taken ? (helper ?? null) : null,
      takenAt: taken ? daysFrom(ctx.now, -daysAgo + 1) : null,
    })
  }
  const persona = ctx.clientPersonaResidentId
  if (persona) for (const { goal, taken } of PERSONA_GOALS) add(persona, goal, taken, 6)

  const waiting = new Map<CareRoleId, number>()
  const people = [...new Set([...caseload.values()].flat())].filter((id) => id !== persona)
  for (const [index, residentId] of people.entries()) {
    for (const goal of GOAL_SETS[index % GOAL_SETS.length]) {
      const { seat } = GOALS[goal]
      const open = waiting.get(seat) ?? 0
      // Only somebody on that seat's own list can be waiting for its holder.
      const waits = open < WAITING_PER_SEAT && Boolean(caseload.get(seat)?.includes(residentId))
      if (waits) waiting.set(seat, open + 1)
      add(residentId, goal, !waits, 3 + (index % 20))
    }
  }
  // Once: what somebody changes while trying the demo stays as they left it.
  if (rows.length > 0) await ctx.db.insert(clientGoal).values(rows).onConflictDoNothing()
  return rows.length
}

async function simulateAppointments(ctx: SimulationContext, caseload: Map<CareRoleId, string[]>) {
  let written = 0
  for (const [seat, meetings] of Object.entries(MEETINGS) as [
    CareRoleId,
    (typeof MEETINGS)[CareRoleId],
  ][]) {
    const staffId = ctx.staffByPersona.get(PERSONA_OF_SEAT[seat])
    // The client persona's own meeting is the first one of the job coach.
    const own = caseload.get(seat) ?? []
    const persona = ctx.clientPersonaResidentId
    const people =
      seat === 'JOB' && persona
        ? [persona, ...own.filter((id) => id !== persona)]
        : own.filter((id) => id !== persona)
    if (!staffId) continue
    for (const [index, meeting] of meetings.entries()) {
      const residentId = people[index]
      if (!residentId) continue
      const values = {
        id: simId('appointment', seat, index),
        residentId,
        staffId,
        domain: seat,
        title: meeting.title,
        location: meeting.location,
        startsAt: workday(ctx.now, meeting.day, meeting.hour),
        status: 'SCHEDULED' as const,
      }
      await ctx.db
        .insert(appointment)
        .values(values)
        .onConflictDoUpdate({ target: appointment.id, set: values })
      written += 1
    }
  }
  return written
}

/** Who writes with which specialist. `client` is the nth person on that desk's own list. */
const CONVERSATIONS: readonly {
  key: string
  desk: DirectDesk
  client: 'persona' | number
  lines: readonly { from: 'client' | 'staff'; hoursAgo: number; body: string }[]
}[] = [
  {
    key: 'job',
    desk: 'JOB',
    client: 'persona',
    lines: [
      {
        from: 'client',
        hoursAgo: 30,
        body: 'Guten Tag. Ich habe meinen Lebenslauf angefangen.',
      },
      {
        from: 'staff',
        hoursAgo: 28,
        body: 'Das ist super! Bringen Sie ihn zum Termin mit, dann machen wir ihn zusammen fertig.',
      },
    ],
  },
  {
    key: 'garden',
    desk: 'VOLUNTEERING',
    client: 0,
    lines: [
      {
        from: 'client',
        hoursAgo: 26,
        body: 'Guten Tag. Ich möchte gerne im Garten mithelfen. Muss ich dafür schon gut Deutsch können?',
      },
    ],
  },
  {
    key: 'first-meeting',
    desk: 'VOLUNTEERING',
    client: 1,
    lines: [
      {
        from: 'client',
        hoursAgo: 52,
        body: 'Das erste Treffen war schön. Wir gehen nächste Woche zusammen in die Bibliothek.',
      },
      {
        from: 'staff',
        hoursAgo: 49,
        body: 'Das freut mich sehr! Schreiben Sie mir, wenn Sie etwas brauchen.',
      },
    ],
  },
]

async function simulateDeskMessages(ctx: SimulationContext, caseload: Map<CareRoleId, string[]>) {
  const persona = ctx.clientPersonaResidentId
  const at = (hoursAgo: number) => daysFrom(ctx.now, -hoursAgo / 24)
  for (const { key, desk, client, lines } of CONVERSATIONS) {
    const others = (caseload.get(desk) ?? []).filter((id) => id !== persona)
    const residentId = client === 'persona' ? persona : others[client]
    const staffId = ctx.staffByPersona.get(PERSONA_OF_SEAT[desk])
    if (!residentId || !staffId) continue
    const updatedAt = at(lines[lines.length - 1].hoursAgo)
    const [thread] = await ctx.db
      .insert(messageThread)
      .values({ id: simId('thread', key), residentId, desk, updatedAt })
      .onConflictDoUpdate({
        target: [messageThread.residentId, messageThread.desk],
        set: { updatedAt },
      })
      .returning({ id: messageThread.id })
    const answered = lines[lines.length - 1].from === 'staff'
    for (const [index, { from, hoursAgo, body }] of lines.entries()) {
      const values = {
        id: simId('message', key, index),
        threadId: thread.id,
        authorResidentId: from === 'client' ? residentId : null,
        authorUserId: from === 'staff' ? staffId : null,
        body,
        createdAt: at(hoursAgo),
        readAt: from === 'client' && answered ? at(hoursAgo - 1) : null,
      }
      await ctx.db
        .insert(message)
        .values(values)
        .onConflictDoUpdate({ target: message.id, set: values })
    }
  }
}

export async function simulateAccompany(ctx: SimulationContext) {
  const personas = Object.values(PERSONA_OF_SEAT).flatMap(
    (key) => ctx.staffByPersona.get(key) ?? [],
  )
  const seats =
    personas.length > 0 && ctx.residentIds.length > 0
      ? await ctx.db
          .select({ residentId: careAssignment.residentId, seat: careAssignment.role })
          .from(careAssignment)
          .where(
            and(
              inArray(careAssignment.staffId, personas),
              inArray(careAssignment.residentId, ctx.residentIds),
            ),
          )
          .orderBy(careAssignment.residentId)
      : []
  const caseload = new Map<CareRoleId, string[]>()
  for (const { residentId, seat } of seats) {
    caseload.set(seat, [...(caseload.get(seat) ?? []), residentId])
  }
  const goals = await simulateGoals(ctx, caseload)
  const appointments = await simulateAppointments(ctx, caseload)
  await simulateDeskMessages(ctx, caseload)
  return { goals, appointments }
}
