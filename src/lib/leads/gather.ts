/** The daily round over the public job lists: new ones in, vanished ones marked. */
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { REGION } from '@/lib/config/regions'
import { db, jobLead } from '@/lib/db'
import { logger } from '@/lib/logger'
import { readSource, type Lead } from './sources'

const AT_ONCE = 500

export async function gatherLeads(now: Date): Promise<Record<string, number>> {
  const added: Record<string, number> = {}
  for (const source of REGION.jobSources) {
    try {
      const leads = await readSource(source)
      // An empty answer is a broken source, not an employer without jobs:
      // believing it would mark every one of theirs as gone.
      if (leads.length === 0) throw new Error(`${source.id} lists nothing`)
      added[source.id] = await saveLeads(source.id, leads)
      await markGone(source.id, leads, now)
    } catch (error) {
      logger.errorWithCause('Reading a job list failed', error, { source: source.id })
    }
  }
  return added
}

/** Rows already known stay as they were decided. Returns how many are new. */
export async function saveLeads(
  source: string,
  leads: readonly Lead[],
  isSimulated = false,
): Promise<number> {
  let added = 0
  for (let from = 0; from < leads.length; from += AT_ONCE) {
    const rows = await db
      .insert(jobLead)
      .values(leads.slice(from, from + AT_ONCE).map((lead) => ({ ...lead, source, isSimulated })))
      .onConflictDoNothing()
      .returning({ id: jobLead.id })
    added += rows.length
  }
  return added
}

async function markGone(source: string, leads: readonly Lead[], now: Date): Promise<void> {
  const listed = leads.map(({ externalId }) => externalId)
  const known = await db
    .select({ id: jobLead.id, externalId: jobLead.externalId, goneAt: jobLead.goneAt })
    .from(jobLead)
    .where(eq(jobLead.source, source))
  const still = new Set(listed)
  const gone = known.filter((row) => !row.goneAt && !still.has(row.externalId)).map(({ id }) => id)
  const back = known.filter((row) => row.goneAt && still.has(row.externalId)).map(({ id }) => id)
  if (gone.length > 0)
    await db
      .update(jobLead)
      .set({ goneAt: now })
      .where(and(inArray(jobLead.id, gone), isNull(jobLead.goneAt)))
  if (back.length > 0)
    await db
      .update(jobLead)
      .set({ goneAt: sql`null` })
      .where(inArray(jobLead.id, back))
}
