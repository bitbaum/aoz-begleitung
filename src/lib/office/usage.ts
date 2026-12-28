import { and, gte, inArray, isNotNull, sql } from 'drizzle-orm'
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core'
import { usageReport, type Use, type UsageReport } from '@bitbaum/adminkit/numbers'
import type { AuthUser } from '@/lib/auth'
import { hasModule } from '@/lib/config/brand'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import {
  choreOccurrence,
  db,
  eventRsvp,
  incident,
  maintenanceRequest,
  marketplacePost,
  message,
  opportunityApplication,
  resident,
  ruleAcknowledgement,
} from '@/lib/db'
import { residentIdInWorld, residentWorldFilter } from '@/lib/simulation/world'
import { getDateDaysAgo } from '@/lib/utils'

/** The charts show 13 weeks; a week more, so the first comparison is whole. */
const WINDOW_DAYS = 98

interface Source {
  what: string
  table: PgTable
  who: AnyPgColumn
  at: AnyPgColumn
}

/**
 * What clients do in the portal, read from the rows the product keeps anyway:
 * no tracking exists for this. Reported as totals only. The Numbers screen can
 * list people; it is told not to, because who uses the portal how often is a
 * private matter of that person.
 */
function sources(): Source[] {
  return [
    {
      what: 'Nachricht geschrieben',
      table: message,
      who: message.authorResidentId,
      at: message.createdAt,
    },
    {
      what: 'Ämtli erledigt',
      table: choreOccurrence,
      who: choreOccurrence.doneByResidentId,
      at: choreOccurrence.closedAt,
    },
    {
      what: 'Schaden gemeldet',
      table: maintenanceRequest,
      who: maintenanceRequest.reportedById,
      at: maintenanceRequest.createdAt,
    },
    {
      what: 'Vorfall gemeldet',
      table: incident,
      who: incident.reportedById,
      at: incident.createdAt,
    },
    {
      what: 'Hausregeln bestätigt',
      table: ruleAcknowledgement,
      who: ruleAcknowledgement.residentId,
      at: ruleAcknowledgement.acknowledgedAt,
    },
    ...(hasModule('events')
      ? [
          {
            what: 'Für Anlass zugesagt',
            table: eventRsvp,
            who: eventRsvp.residentId,
            at: eventRsvp.createdAt,
          },
        ]
      : []),
    ...(hasModule('integration')
      ? [
          {
            what: 'Interesse an einem Platz',
            table: opportunityApplication,
            who: opportunityApplication.residentId,
            at: opportunityApplication.createdAt,
          },
        ]
      : []),
    ...(hasModule('marketplace')
      ? [
          {
            what: 'Auf dem Marktplatz angeboten',
            table: marketplacePost,
            who: marketplacePost.postedById,
            at: marketplacePost.createdAt,
          },
        ]
      : []),
  ]
}

export async function loadUsage(viewer: AuthUser): Promise<UsageReport> {
  const since = getDateDaysAgo(WINDOW_DAYS)
  const [people, ...acts] = await Promise.all([
    db.query.resident.findMany({
      where: and(
        residentWorldFilter(viewer),
        inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
      ),
      columns: { id: true, createdAt: true, isPlaceholder: true },
    }),
    ...sources().map(async ({ what, table, who, at }): Promise<Use[]> => {
      // The Zurich day, worked out where the rows are: there are many of them.
      const day = sql<string>`to_char(${at} at time zone 'UTC' at time zone 'Europe/Zurich', 'YYYY-MM-DD')`
      const rows = await db
        .select({ who, day })
        .from(table)
        .where(and(isNotNull(who), gte(at, since), residentIdInWorld(viewer, who)))
      return rows.map((row) => ({
        actor: row.who as string,
        day: row.day,
        what,
      }))
    }),
  ])
  return usageReport(
    {
      people: people
        .filter((person) => !person.isPlaceholder)
        .map((person) => ({ id: person.id, joined: person.createdAt })),
      use: acts.flat(),
    },
    new Date(),
  )
}
