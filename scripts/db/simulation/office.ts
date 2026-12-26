/**
 * What the office receives in the simulated world: messages from clients, two
 * complaints (one answered), two presentation links and a question. Without
 * them the demo would open on empty lists.
 */
import { eq, inArray } from 'drizzle-orm'
import { complaint, message, messageThread, presentationLink, presentationQuestion } from '@/lib/db'
import { daysFrom, simId, type SimulationContext, type SimulationDb } from './context'
import type { ResetStep } from './reset'

/** Who wrote, how many hours ago, and what. The last word decides who is waiting. */
const CONVERSATIONS: { from: 'client' | 'team'; hoursAgo: number; body: string }[][] = [
  [
    { from: 'client', hoursAgo: 52, body: 'Guten Tag, ich habe am Freitag um 9 Uhr einen Termin.' },
    {
      from: 'client',
      hoursAgo: 51,
      body: 'Können Sie mir sagen, welche Unterlagen ich mitbringen muss?',
    },
    {
      from: 'team',
      hoursAgo: 47,
      body: 'Guten Tag. Bitte nehmen Sie Ihren Ausweis und den letzten Brief mit. Ich komme um 8.40 Uhr vorbei, dann gehen wir zusammen.',
    },
    { from: 'client', hoursAgo: 46, body: 'Super, vielen Dank!' },
    { from: 'team', hoursAgo: 45, body: 'Gerne. Bis Freitag!' },
  ],
  [
    {
      from: 'client',
      hoursAgo: 5,
      body: 'Die Heizung in meinem Zimmer ist seit gestern kalt. Können Sie jemanden schicken?',
    },
  ],
  [
    {
      from: 'client',
      hoursAgo: 27,
      body: 'Gibt es im Januar noch einen freien Platz im Deutschkurs am Abend?',
    },
  ],
]

async function simulateMessages(ctx: SimulationContext) {
  const team = ctx.staffByPersona.get('betreuung')
  if (!team) return
  // Counted back from an afternoon already past, so nobody writes at four in the morning.
  const afternoon = new Date(ctx.now)
  afternoon.setUTCHours(14, 20, 0, 0)
  if (afternoon > ctx.now) afternoon.setUTCDate(afternoon.getUTCDate() - 1)
  const others = ctx.residentIds.filter((id) => id !== ctx.clientPersonaResidentId)
  const writers = [ctx.clientPersonaResidentId, others[2], others[7]]
  for (const [index, lines] of CONVERSATIONS.entries()) {
    const residentId = writers[index]
    if (!residentId) continue
    const at = (hoursAgo: number) => daysFrom(afternoon, -hoursAgo / 24)
    const updatedAt = at(lines[lines.length - 1].hoursAgo)
    // One thread per person: the portal may already have opened it.
    const [thread] = await ctx.db
      .insert(messageThread)
      .values({
        id: simId('thread', index),
        residentId,
        desk: 'TEAM',
        createdAt: at(lines[0].hoursAgo),
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [messageThread.residentId, messageThread.desk],
        set: { updatedAt },
      })
      .returning({ id: messageThread.id })
    const answered = lines[lines.length - 1].from === 'team'
    for (const [line, { from, hoursAgo, body }] of lines.entries()) {
      const values = {
        id: simId('message', index, line),
        threadId: thread.id,
        authorResidentId: from === 'client' ? residentId : null,
        authorUserId: from === 'team' ? team : null,
        body,
        createdAt: at(hoursAgo),
        readAt: answered ? at(hoursAgo - 0.5) : null,
      }
      await ctx.db
        .insert(message)
        .values(values)
        .onConflictDoUpdate({ target: message.id, set: values })
    }
  }
}

export async function simulateOffice(ctx: SimulationContext) {
  const { db, now, residentIds, staffByPersona } = ctx
  await simulateMessages(ctx)
  const admin = staffByPersona.get('admin') ?? null
  const complaints = [
    {
      id: simId('complaint', 1),
      createdAt: daysFrom(now, -2),
      residentId: null,
      subject: 'ACCOMMODATION' as const,
      body: 'Die Waschküche ist am Abend immer abgeschlossen. Wer tagsüber arbeitet, kann nie waschen.',
      status: 'OPEN' as const,
    },
    {
      id: simId('complaint', 2),
      createdAt: daysFrom(now, -19),
      residentId: residentIds[3] ?? null,
      subject: 'DECISION' as const,
      body: 'Ich habe nicht verstanden, warum mein Antrag auf ein Einzelzimmer abgelehnt wurde.',
      status: 'ANSWERED' as const,
      response: 'Wir haben den Entscheid gemeinsam besprochen und schriftlich begründet.',
      respondedAt: daysFrom(now, -15),
      respondedByUserId: admin,
    },
  ]
  for (const row of complaints) {
    const values = { ...row, isSimulated: true }
    await db
      .insert(complaint)
      .values(values)
      .onConflictDoUpdate({ target: complaint.id, set: values })
  }

  const links = [
    {
      id: simId('presentation', 1),
      createdAt: daysFrom(now, -6),
      presentation: 'leitung',
      recipient: 'Gemeinde Beispielwil',
      openedCount: 3,
      lastOpenedAt: daysFrom(now, -1),
    },
    {
      id: simId('presentation', 2),
      createdAt: daysFrom(now, -4),
      presentation: 'datenschutz',
      recipient: 'Datenschutzstelle Beispielwil',
    },
  ]
  for (const row of links) {
    const values = { ...row, isSimulated: true, createdById: admin }
    await db
      .insert(presentationLink)
      .values(values)
      .onConflictDoUpdate({ target: presentationLink.id, set: values })
  }
  const question = {
    id: simId('question', 1),
    createdAt: daysFrom(now, -1),
    linkId: links[0].id,
    body: 'Können wir mit einem einzigen Haus anfangen? Und wer schult das Team?',
  }
  await db
    .insert(presentationQuestion)
    .values(question)
    .onConflictDoUpdate({ target: presentationQuestion.id, set: question })
}

export function officeResetSteps(db: SimulationDb): ResetStep[] {
  const links = db
    .select({ id: presentationLink.id })
    .from(presentationLink)
    .where(eq(presentationLink.isSimulated, true))
  return [
    {
      label: 'presentation questions',
      query: db.delete(presentationQuestion).where(inArray(presentationQuestion.linkId, links)),
    },
    {
      label: 'presentation links',
      query: db.delete(presentationLink).where(eq(presentationLink.isSimulated, true)),
    },
    { label: 'complaints', query: db.delete(complaint).where(eq(complaint.isSimulated, true)) },
  ]
}
