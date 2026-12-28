/**
 * The jobs a coach could put on the board, those first that suit the most of
 * the people they accompany. How many people is a reason to look at a job; it
 * says nothing about any of them.
 */
import { and, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm'
import { kindOfTitle, taskMixOfTitle } from '@/lib/config/task-words'
import { db, jobLead, opportunity } from '@/lib/db'
import { fitOf } from '@/lib/match/jobs'
import { wishesAround, type MatchingStaff } from '@/lib/opportunities/matching'
import { opportunityWorldFilter, viewerWorld, type WorldViewer } from '@/lib/simulation/world'

const inWorld = (viewer: WorldViewer) => eq(jobLead.isSimulated, viewerWorld(viewer))

export const openLeads = (viewer: WorldViewer) =>
  and(eq(jobLead.status, 'NEW'), isNull(jobLead.goneAt), inWorld(viewer))

export async function leadQueue(staff: MatchingStaff, limit: number) {
  const [leads, wishes] = await Promise.all([
    db.query.jobLead.findMany({
      where: openLeads(staff),
      columns: {
        id: true,
        source: true,
        title: true,
        organisation: true,
        location: true,
        url: true,
        createdAt: true,
      },
      orderBy: [desc(jobLead.createdAt), desc(jobLead.id)],
    }),
    wishesAround(staff),
  ])
  const rows = leads
    .map((lead) => {
      const taskMix = taskMixOfTitle(lead.title)
      const facts = { title: lead.title, taskMix, germanLevel: null, hoursPerWeek: null }
      return {
        ...lead,
        taskMix,
        kind: kindOfTitle(lead.title),
        suits: wishes.filter((one) => fitOf(facts, one)).length,
      }
    })
    .sort((a, b) => b.suits - a.suits)
  return {
    rows: rows.slice(0, limit),
    total: rows.length,
    suiting: rows.filter((row) => row.suits > 0).length,
  }
}
export type LeadRow = Awaited<ReturnType<typeof leadQueue>>['rows'][number]

/** Listings still on the board although their employer took the job down. */
export async function goneListings(viewer: WorldViewer) {
  return db
    .select({
      id: opportunity.id,
      title: opportunity.title,
      organisation: opportunity.organisation,
      goneAt: jobLead.goneAt,
    })
    .from(jobLead)
    .innerJoin(opportunity, eq(opportunity.id, jobLead.opportunityId))
    .where(
      and(
        isNotNull(jobLead.goneAt),
        inArray(opportunity.status, ['PUBLISHED']),
        isNull(opportunity.takenAt),
        opportunityWorldFilter(viewer),
      ),
    )
}
