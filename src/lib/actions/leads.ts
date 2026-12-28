'use server'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { logAudit } from '@/lib/audit'
import { requirePermission } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/auth/rate-limit'
import { permitRequirementIsStated, PERMIT_REQUIREMENTS } from '@/lib/config/opportunities'
import { kindOfTitle, taskMixOfTitle } from '@/lib/config/task-words'
import { db, jobLead, opportunity } from '@/lib/db'
import { saveLeads } from '@/lib/leads/gather'
import { openLeads } from '@/lib/leads/queue'
import { readPastedJobs } from '@/lib/leads/read-pasted'
import { logger } from '@/lib/logger'
import { tellWhomItSuits } from '@/lib/opportunities/matching'
import { refreshTranslations } from '@/lib/opportunities/refresh-translations'
import { viewerWorld } from '@/lib/simulation/world'

export interface LeadState {
  error?: string
  done?: string
}

const GONE = 'Jemand war schneller: Über diese Stelle ist schon entschieden.'

function refresh() {
  for (const path of ['/opportunities', '/opportunities/suggestions', '/portal/opportunities', '/'])
    revalidatePath(path)
}

/**
 * «Aufnehmen»: the job goes on the board as it is, and the clients it suits are
 * told. The permit route is what the coach saw and pressed, never assumed here.
 */
export async function takeLead(_previous: LeadState, formData: FormData): Promise<LeadState> {
  const staff = await requirePermission('opportunities:write')
  const id = String(formData.get('id') ?? '')
  const permit = PERMIT_REQUIREMENTS.find((one) => one === formData.get('permit'))
  const lead = await db.query.jobLead.findFirst({
    where: and(eq(jobLead.id, id), openLeads(staff)),
  })
  if (!lead) return { error: GONE }
  const kind = kindOfTitle(lead.title)
  if (!permit || !permitRequirementIsStated(kind, permit))
    return { error: 'Bitte wählen Sie, wie die Arbeit gemeldet oder bewilligt wird.' }

  let created: string | null
  try {
    created = await db.transaction(async (tx) => {
      // Claimed first: two colleagues pressing at once make one listing.
      const [mine] = await tx
        .update(jobLead)
        .set({ status: 'TAKEN', decidedAt: new Date(), decidedByUserId: staff.id })
        .where(and(eq(jobLead.id, id), eq(jobLead.status, 'NEW')))
        .returning({ id: jobLead.id })
      if (!mine) return null
      const [row] = await tx
        .insert(opportunity)
        .values({
          kind,
          title: lead.title,
          description: 'Alles Weitere steht im Inserat des Betriebs.',
          organisation: lead.organisation,
          location: lead.location,
          website: lead.url,
          taskMix: taskMixOfTitle(lead.title),
          permitRequirement: permit,
          status: 'PUBLISHED',
          isSimulated: viewerWorld(staff),
          createdByUserId: staff.id,
          updatedByUserId: staff.id,
        })
        .returning({ id: opportunity.id })
      await tx.update(jobLead).set({ opportunityId: row.id }).where(eq(jobLead.id, id))
      return row.id
    })
  } catch (error) {
    logger.errorWithCause('Putting a suggested job on the board failed', error, { id })
    return { error: 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.' }
  }
  if (!created) return { error: GONE }
  const listing = created
  await logAudit({
    action: 'CREATE',
    entity: 'OPPORTUNITY',
    entityId: listing,
    userId: staff.id,
    changes: { title: lead.title, source: lead.source, status: 'PUBLISHED' },
  })
  after(() => refreshTranslations(listing))
  after(() => tellWhomItSuits(listing))
  refresh()
  return { done: listing }
}

/** «Passt nicht»: it does not come back. */
export async function skipLead(id: string): Promise<void> {
  const staff = await requirePermission('opportunities:write')
  await db
    .update(jobLead)
    .set({ status: 'SKIPPED', decidedAt: new Date(), decidedByUserId: staff.id })
    .where(and(eq(jobLead.id, id), openLeads(staff)))
  refresh()
}

/** Several advertisements at once, from a job alert's e-mail. */
export async function pasteLeads(_previous: LeadState, formData: FormData): Promise<LeadState> {
  const staff = await requirePermission('opportunities:write')
  const text = String(formData.get('text') ?? '').trim()
  if (text.length < 10) return { error: 'Bitte fügen Sie den Text mit den Inseraten ein.' }
  if (!consumeRateLimit(`leads-paste:${staff.id}`).allowed)
    return { error: 'Das waren viele auf einmal. Bitte warten Sie einen Moment.' }
  const leads = await readPastedJobs(text)
  if (leads.length === 0)
    return { error: 'Darin war keine Stelle zu erkennen. Steht der Link beim Inserat?' }
  // The demo's own rows never collide with a real colleague's.
  const world = viewerWorld(staff)
  const added = await saveLeads(world ? 'pasted-demo' : 'pasted', leads, world)
  refresh()
  return {
    done:
      added === 0
        ? 'Diese Stellen kennen Sie schon.'
        : added === 1
          ? 'Eine Stelle gefunden. Sie steht unten.'
          : `${added} Stellen gefunden. Sie stehen unten.`,
  }
}
