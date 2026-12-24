/**
 * What the back office shows in the simulated world: two complaints (one
 * answered), two presentation links and a question. Without them the demo
 * Admin would open an area of empty lists.
 */
import { eq, inArray } from 'drizzle-orm'
import { complaint, presentationLink, presentationQuestion } from '@/lib/db'
import { daysFrom, simId, type SimulationContext, type SimulationDb } from './context'
import type { ResetStep } from './reset'

export async function simulateOffice({ db, now, residentIds, staffByPersona }: SimulationContext) {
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
