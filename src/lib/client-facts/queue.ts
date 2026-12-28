/**
 * The approval queue: client-entered facts nobody has looked at yet.
 *
 * It holds what the viewer may REVIEW, not everything they may read: a Jobcoach
 * reads permits and cannot confirm them, so permits in their queue were work
 * nobody could finish. ALL_DOMAINS sees every client's; the others see the
 * clients they accompany, and those nobody accompanies (`clientsToReview`).
 *
 * The rule is applied before the query: a kind a viewer may not review is a
 * query that is never issued. The payload is the leak, not the markup.
 */

import { CLIENT_FACT_LABELS } from '@/lib/constants/labels'
import { and, asc, eq } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

import { clientsToReview } from '@/lib/client-facts/access'
import {
  CLIENT_FACT_KINDS,
  mayReviewFact,
  type ClientFactKind,
  type FactViewer,
} from '@/lib/client-facts/policy'
import { CARE_DOMAIN_STAFF_ROLE, type CareRoleId } from '@/lib/config/care'
import {
  clientHealthContact,
  clientInsurance,
  clientLegalContact,
  clientPermit,
  db,
  user,
} from '@/lib/db'
import { DESK_QUEUE, firstAbout, NO_QUEUE, type Queue, type QueuePage } from '@/lib/inbox/queue'
import { residentIdInWorld, type WorldViewer } from '@/lib/simulation/world'
import { RESIDENT_NAME_SELECT } from '@/lib/utils/resident-name'

export interface QueueItem {
  id: string
  kind: ClientFactKind
  createdAt: Date
  resident: { id: string; code: string; displayName: string | null }
  /** One line describing what was entered — never a diagnosis, by construction. */
  summary: string
  validUntil: Date | null
}

export interface QueueViewer {
  userId: string
  scope: string
  /** The care domains this staff member's ROLE works in. */
  ownDomains?: readonly CareRoleId[]
  /**
   * The viewer's world. When omitted it is read from the user row, so a caller
   * that forgets it still gets the right world rather than the real one.
   */
  world?: WorldViewer
}

async function worldOf(viewer: QueueViewer, world?: WorldViewer | null): Promise<WorldViewer> {
  if (world) return world
  if (viewer.world) return viewer.world
  const row = await db.query.user.findFirst({
    where: eq(user.id, viewer.userId),
    columns: { isSimulated: true },
  })
  return { isSimulated: row?.isSimulated === true }
}

/**
 * Everything awaiting a first look, newest last so the oldest wait is on top.
 *
 * PENDING only. A confirmed fact is not work, and a rejected one is waiting on
 * the client, not on staff — leaving either in the queue would make the number
 * beside it stop meaning "things I have to do".
 */
export async function pendingFactQueue(
  viewer: QueueViewer,
  worldViewer?: WorldViewer | null,
  page: QueuePage = { limit: DESK_QUEUE },
): Promise<Queue<QueueItem>> {
  const seats: CareRoleId[] = [...(viewer.ownDomains ?? [])]
  const factViewer: FactViewer = { scope: viewer.scope, seatsForClient: seats }

  const kinds = CLIENT_FACT_KINDS.filter((kind) => mayReviewFact(kind, factViewer))
  if (kinds.length === 0) return NO_QUEUE

  const items: QueueItem[] = []
  let total = 0
  const world = await worldOf(viewer, worldViewer)
  const mine = (residentId: PgColumn) =>
    and(
      residentIdInWorld(world, residentId),
      viewer.scope === 'ALL_DOMAINS' ? undefined : clientsToReview(viewer.userId, residentId),
    )

  for (const kind of kinds) {
    if (kind === 'INSURANCE') {
      const where = and(eq(clientInsurance.status, 'PENDING'), mine(clientInsurance.residentId))
      total += await db.$count(clientInsurance, where)
      const rows = await db.query.clientInsurance.findMany({
        where,
        orderBy: [...firstAbout(page, clientInsurance.residentId), asc(clientInsurance.createdAt)],
        limit: page.limit,
        columns: { id: true, createdAt: true, insurerName: true, validUntil: true },
        with: { resident: { columns: RESIDENT_NAME_SELECT } },
      })
      items.push(
        ...rows.map((row) => ({
          id: row.id,
          kind,
          createdAt: row.createdAt,
          resident: row.resident,
          summary: row.insurerName,
          validUntil: row.validUntil,
        })),
      )
    }

    if (kind === 'HEALTH_CONTACT') {
      const where = and(
        eq(clientHealthContact.status, 'PENDING'),
        mine(clientHealthContact.residentId),
      )
      total += await db.$count(clientHealthContact, where)
      const rows = await db.query.clientHealthContact.findMany({
        where,
        orderBy: [
          ...firstAbout(page, clientHealthContact.residentId),
          asc(clientHealthContact.createdAt),
        ],
        limit: page.limit,
        columns: { id: true, createdAt: true, name: true, profession: true },
        with: { resident: { columns: RESIDENT_NAME_SELECT } },
      })
      items.push(
        ...rows.map((row) => ({
          id: row.id,
          kind,
          createdAt: row.createdAt,
          resident: row.resident,
          summary: `${row.profession} — ${row.name}`,
          validUntil: null,
        })),
      )
    }

    if (kind === 'LEGAL_CONTACT') {
      const where = and(
        eq(clientLegalContact.status, 'PENDING'),
        mine(clientLegalContact.residentId),
      )
      total += await db.$count(clientLegalContact, where)
      const rows = await db.query.clientLegalContact.findMany({
        where,
        orderBy: [
          ...firstAbout(page, clientLegalContact.residentId),
          asc(clientLegalContact.createdAt),
        ],
        limit: page.limit,
        columns: { id: true, createdAt: true, name: true, role: true, organisation: true },
        with: { resident: { columns: RESIDENT_NAME_SELECT } },
      })
      items.push(
        ...rows.map((row) => ({
          id: row.id,
          kind,
          createdAt: row.createdAt,
          resident: row.resident,
          summary: [row.role, row.name, row.organisation].filter(Boolean).join(' — '),
          validUntil: null,
        })),
      )
    }

    if (kind === 'PERMIT') {
      const where = and(eq(clientPermit.status, 'PENDING'), mine(clientPermit.residentId))
      total += await db.$count(clientPermit, where)
      const rows = await db.query.clientPermit.findMany({
        where,
        orderBy: [...firstAbout(page, clientPermit.residentId), asc(clientPermit.createdAt)],
        limit: page.limit,
        columns: { id: true, createdAt: true, type: true, validUntil: true },
        with: { resident: { columns: RESIDENT_NAME_SELECT } },
      })
      items.push(
        ...rows.map((row) => ({
          id: row.id,
          kind,
          createdAt: row.createdAt,
          resident: row.resident,
          summary: CLIENT_FACT_LABELS.permitTypes[row.type] ?? row.type,
          validUntil: row.validUntil,
        })),
      )
    }
  }

  // Oldest first: the person who has waited longest is the one to answer.
  const oldestFirst = items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  return { rows: oldestFirst.slice(0, page.limit), total }
}

/** Which staff role corresponds to a care domain — derived, never restated. */
export const DOMAIN_ROLE = CARE_DOMAIN_STAFF_ROLE
