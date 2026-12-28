/**
 * The job coach's morning in the demo: fresh advertisements to say yes or no
 * to, and Selam, who practises for an interview and asks for a look at the CV.
 *
 * Put back once a day, not at every sign-in: whoever shows the demo changes
 * sides in the middle of a story, and must find what they just did.
 * Writes ONLY `isSimulated` rows, or rows of an invented person.
 */
import { and, eq, gt, inArray } from 'drizzle-orm'
import {
  clientNotice,
  jobLead,
  opportunity,
  resident,
  workPreparation,
  type db as appDb,
} from '@/lib/db'
import { CV_ASKED, CV_SEEN, questionTopic, workplaceTopic } from '@/lib/config/readiness'

type Db = typeof appDb

const HOUR_MS = 60 * 60 * 1000
const FRESH_HOURS = 20
const SOURCE = 'demo'

/** Invented firms. */
const LEADS = [
  ['Mitarbeiter*in Lager und Versand', 'Muster Logistik AG', 'Altstetten'],
  ['Küchenhilfe, 60%', 'Restaurant Beispielhof', 'Oerlikon'],
  ['Praktikum Bauzeichnen', 'Muster Architektur GmbH', 'Wiedikon'],
  ['Reinigungskraft am Abend', 'Beispiel Reinigung AG', 'Schlieren'],
  ['Pflegehelfer*in', 'Pflegezentrum Musterpark', 'Dübendorf'],
  ['Aushilfe Verkauf', 'Musterladen', 'Winterthur'],
] as const

export async function demoWorkIsFresh(db: Db, clientId: string, now: Date): Promise<boolean> {
  const asked = await db.query.workPreparation.findFirst({
    where: and(
      eq(workPreparation.residentId, clientId),
      eq(workPreparation.topic, CV_ASKED),
      gt(workPreparation.doneAt, new Date(now.getTime() - FRESH_HOURS * HOUR_MS)),
    ),
    columns: { topic: true },
  })
  return asked !== undefined
}

export async function writeDemoWork(
  db: Db,
  { clientId, placeId, now }: { clientId: string; placeId: string; now: Date },
): Promise<void> {
  const client = await db.query.resident.findFirst({
    where: and(eq(resident.id, clientId), eq(resident.isSimulated, true)),
    columns: { id: true },
  })
  if (!client) return
  const earlier = (hours: number) => new Date(now.getTime() - hours * HOUR_MS)
  const prepared = [
    {
      topic: questionTopic('about'),
      note: 'Ich heisse Selam. Ich habe fünf Jahre auf dem Bau gezeichnet und geplant. Ich möchte hier wieder in diesem Beruf arbeiten.',
      hours: 30,
    },
    {
      topic: questionTopic('why'),
      note: 'Ihre Firma plant Schulhäuser. Das gefällt mir, weil ich gern für Menschen baue.',
      hours: 29,
    },
    { topic: workplaceTopic('time'), note: null, hours: 28 },
    { topic: CV_ASKED, note: null, hours: 2 },
  ]

  await db.transaction(async (tx) => {
    const mine = and(eq(jobLead.source, SOURCE), eq(jobLead.isSimulated, true))
    // Places a visitor made out of yesterday's advertisements.
    const taken = await tx.select({ id: jobLead.opportunityId }).from(jobLead).where(mine)
    const made = taken.flatMap(({ id }) => id ?? [])
    if (made.length > 0)
      await tx
        .update(opportunity)
        .set({ status: 'ARCHIVED' })
        .where(and(inArray(opportunity.id, made), eq(opportunity.isSimulated, true)))
    await tx.delete(jobLead).where(mine)
    await tx.insert(jobLead).values(
      LEADS.map(([title, organisation, location], index) => ({
        source: SOURCE,
        externalId: String(index),
        title,
        organisation,
        location,
        createdAt: earlier(index + 1),
        isSimulated: true,
      })),
    )

    await tx
      .delete(workPreparation)
      .where(and(eq(workPreparation.residentId, clientId), eq(workPreparation.topic, CV_SEEN)))
    for (const { topic, note, hours } of prepared) {
      const values = { note, doneAt: earlier(hours), byUserId: null }
      await tx
        .insert(workPreparation)
        .values({ residentId: clientId, topic, ...values })
        .onConflictDoUpdate({
          target: [workPreparation.residentId, workPreparation.topic],
          set: values,
        })
    }
    const seen = { createdAt: now, seenAt: null }
    await tx
      .insert(clientNotice)
      .values({ residentId: clientId, kind: 'PLACE_FITS', subjectId: placeId, ...seen })
      .onConflictDoUpdate({
        target: [clientNotice.residentId, clientNotice.kind, clientNotice.subjectId],
        set: seen,
      })
  })
}
