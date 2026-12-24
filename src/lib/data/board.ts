/**
 * Board queries for the S1 tables. I/O only — the rules live in
 * `lib/opportunities/*` and `lib/config/work-permits.ts`.
 *
 * Two worlds: listings are explicitly world-scoped. Partner links are real-only;
 * a client's find, an external application, a trial check-in (through its
 * application) and the correction a check-in raised belong to the client's
 * world. Staff reads filter by the viewer; reads with no viewer (the partner
 * board) see the real world only. @see lib/simulation/world.ts
 */

import { and, asc, desc, eq, inArray, isNull, or, type SQL } from 'drizzle-orm'
import {
  clientFoundListing,
  clientPermit,
  db,
  externalApplication,
  listingCorrection,
  opportunityApplication,
  resident,
  partnerLink,
  partnerListing,
  trialCheckIn,
} from '@/lib/db'
import { permitLetterFromClientPermit, type ClientPermitLetter } from '@/lib/config/work-permits'
import { isActiveStage, isOpenForNewPeople } from '@/lib/opportunities/pipeline'
import { trialCheckInDue } from '@/lib/opportunities/trial'
import { RESIDENT_NAME_SELECT, residentName, type NamedResident } from '@/lib/utils/resident-name'
import type { ApplicationStageId } from '@/lib/config/opportunities'
import {
  opportunityIdInWorld,
  residentIdInWorld,
  viewerWorld,
  type WorldViewer,
} from '@/lib/simulation/world'

/** Applications whose client is in the viewer's world (subquery). */
function applicationsInWorld(viewer: WorldViewer | undefined) {
  return db
    .select({ id: opportunityApplication.id })
    .from(opportunityApplication)
    .where(
      and(
        residentIdInWorld(viewer, opportunityApplication.residentId),
        opportunityIdInWorld(viewer, opportunityApplication.opportunityId),
      ),
    )
}

/**
 * Corrections in the viewer's world. One raised without a check-in (or whose
 * check-in is gone) names nobody, so it counts as real: a persona sees only
 * corrections from simulated check-ins.
 */
function correctionInWorld(viewer: WorldViewer | undefined): SQL {
  const fromWorld = inArray(
    listingCorrection.checkInId,
    db
      .select({ id: trialCheckIn.id })
      .from(trialCheckIn)
      .where(inArray(trialCheckIn.applicationId, applicationsInWorld(viewer))),
  )
  return viewerWorld(viewer) ? fromWorld : or(isNull(listingCorrection.checkInId), fromWorld)!
}

/**
 * The client's OWN permit letter, as entered once under «Meine Unterlagen» —
 * used ONLY for what their own board view says. Never read for a decision: `never-an-input-to-a-decision.test.ts` keeps it out of the rules.
 */
export async function ownPermitLetter(residentId: string): Promise<ClientPermitLetter | null> {
  const row = await db.query.clientPermit.findFirst({
    where: eq(clientPermit.residentId, residentId),
    columns: { type: true },
  })
  return permitLetterFromClientPermit(row?.type)
}

/** What a client brought, for their own «Ihre Meldungen» list: title and stand only. */
export async function foundListingsBy(residentId: string) {
  const self = await db.query.resident.findFirst({
    where: eq(resident.id, residentId),
    columns: { isSimulated: true },
  })
  if (!self) return []
  const rows = await db.query.clientFoundListing.findMany({
    where: and(
      eq(clientFoundListing.residentId, residentId),
      opportunityIdInWorld(self, clientFoundListing.opportunityId),
    ),
    columns: { id: true, createdAt: true },
    with: { opportunity: { columns: { id: true, title: true, status: true } } },
    orderBy: [desc(clientFoundListing.createdAt)],
  })
  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    opportunity: row.opportunity as unknown as { id: string; title: string; status: string },
  }))
}

/** Started places this client has not yet said how they went. Drives a line on the home. */
export async function trialCheckInsDue(residentId: string): Promise<number> {
  const started = await db.query.opportunityApplication.findMany({
    where: and(
      eq(opportunityApplication.residentId, residentId),
      eq(opportunityApplication.stage, 'STARTED'),
    ),
    columns: { id: true, stage: true, stageChangedAt: true },
  })
  const answered = await clientCheckInsAnswered(started.map((row) => row.id))
  return started.filter((row) => trialCheckInDue(row, answered.has(row.id))).length
}

/** Applications this client already answered the trial check-in for. */
export async function clientCheckInsAnswered(applicationIds: readonly string[]) {
  if (applicationIds.length === 0) return new Set<string>()
  const rows = await db.query.trialCheckIn.findMany({
    where: and(
      inArray(trialCheckIn.applicationId, [...applicationIds]),
      eq(trialCheckIn.respondent, 'CLIENT'),
    ),
    columns: { applicationId: true },
  })
  return new Set(rows.map((row) => row.applicationId))
}

export async function externalApplicationsFor(residentId: string) {
  return db.query.externalApplication.findMany({
    where: eq(externalApplication.residentId, residentId),
    columns: { id: true, employer: true, position: true, appliedOn: true },
    orderBy: [desc(externalApplication.appliedOn), desc(externalApplication.createdAt)],
  })
}

/**
 * Where a listing came from, for staff: a client's find (with the finder —
 * staff answer that person) or a partner link. Null for a coach's own entry.
 */
export async function listingSource(opportunityId: string, viewer: WorldViewer) {
  const [found, partner] = await Promise.all([
    db.query.clientFoundListing.findFirst({
      // The finder is a person: another world's find is not shown at all.
      where: and(
        eq(clientFoundListing.opportunityId, opportunityId),
        residentIdInWorld(viewer, clientFoundListing.residentId),
      ),
      columns: {
        id: true,
        createdAt: true,
        sourceUrl: true,
        sourceText: true,
        photoMimeType: true,
        aiDrafted: true,
      },
      with: { resident: { columns: RESIDENT_NAME_SELECT } },
    }),
    db.query.partnerListing.findFirst({
      where: eq(partnerListing.opportunityId, opportunityId),
      columns: { id: true },
      with: { link: { columns: { id: true, organisation: true, revokedAt: true } } },
    }),
  ])
  if (found) {
    const finder = found.resident as unknown as NamedResident | null
    return {
      kind: 'CLIENT' as const,
      createdAt: found.createdAt,
      sourceUrl: found.sourceUrl,
      sourceText: found.sourceText,
      hasPhoto: found.photoMimeType !== null,
      aiDrafted: found.aiDrafted,
      finderName: finder ? residentName(finder) : null,
    }
  }
  if (partner) {
    const link = partner.link as unknown as { organisation: string; revokedAt: Date | null }
    return { kind: 'PARTNER' as const, organisation: link.organisation, revoked: !!link.revokedAt }
  }
  return null
}

export type ListingSource = NonNullable<Awaited<ReturnType<typeof listingSource>>>

/** The photo of a found notice, for the staff route that serves it. */
export async function foundPhoto(opportunityId: string, viewer: WorldViewer) {
  const row = await db.query.clientFoundListing.findFirst({
    where: and(
      eq(clientFoundListing.opportunityId, opportunityId),
      residentIdInWorld(viewer, clientFoundListing.residentId),
    ),
    columns: { photo: true, photoMimeType: true },
  })
  return row?.photo && row.photoMimeType ? { bytes: row.photo, mimeType: row.photoMimeType } : null
}

/** Which of these listings came from a client or a partner — for list chips. */
export async function listingSources(ids: readonly string[], viewer: WorldViewer) {
  const out = new Map<string, 'CLIENT' | 'PARTNER'>()
  if (ids.length === 0) return out
  const [found, partner] = await Promise.all([
    db.query.clientFoundListing.findMany({
      where: and(
        inArray(clientFoundListing.opportunityId, [...ids]),
        residentIdInWorld(viewer, clientFoundListing.residentId),
      ),
      columns: { opportunityId: true },
    }),
    db.query.partnerListing.findMany({
      where: inArray(partnerListing.opportunityId, [...ids]),
      columns: { opportunityId: true },
    }),
  ])
  for (const row of partner) out.set(row.opportunityId, 'PARTNER')
  for (const row of found) out.set(row.opportunityId, 'CLIENT')
  return out
}

/** Check-ins and corrections on one listing, for the coach. Answers, no ratings. */
export async function listingFeedback(opportunityId: string, viewer: WorldViewer) {
  const [checkIns, corrections] = await Promise.all([
    db
      .select({
        id: trialCheckIn.id,
        createdAt: trialCheckIn.createdAt,
        respondent: trialCheckIn.respondent,
        matchesDescription: trialCheckIn.matchesDescription,
        wantsToContinue: trialCheckIn.wantsToContinue,
        listingWrong: trialCheckIn.listingWrong,
        note: trialCheckIn.note,
        applicationId: trialCheckIn.applicationId,
      })
      .from(trialCheckIn)
      .innerJoin(opportunityApplication, eq(opportunityApplication.id, trialCheckIn.applicationId))
      .where(
        and(
          eq(opportunityApplication.opportunityId, opportunityId),
          residentIdInWorld(viewer, opportunityApplication.residentId),
        ),
      )
      .orderBy(desc(trialCheckIn.createdAt)),
    db.query.listingCorrection.findMany({
      where: and(eq(listingCorrection.opportunityId, opportunityId), correctionInWorld(viewer)),
      orderBy: [desc(listingCorrection.createdAt)],
    }),
  ])
  return { checkIns, corrections }
}

/** Every partner link, newest first, with how many listings each brought. */
export async function partnerLinksOverview() {
  const links = await db.query.partnerLink.findMany({
    columns: { id: true, organisation: true, createdAt: true, revokedAt: true, lastUsedAt: true },
    with: { listings: { columns: { id: true } } },
    orderBy: [desc(partnerLink.createdAt)],
  })
  return links.map(({ listings, ...link }) => ({
    ...link,
    listingCount: (listings as unknown as unknown[]).length,
  }))
}

/**
 * What a partner sees through its link: its listings, live or not, and how
 * many people showed interest — COUNTS, and never a name or a resident id.
 * The started engagements are listed only by date, so a host can answer the
 * check-in about "the placement that started on 3 December".
 */
export async function partnerBoard(partnerLinkId: string) {
  const rows = await db.query.partnerListing.findMany({
    where: eq(partnerListing.partnerLinkId, partnerLinkId),
    columns: { opportunityId: true },
    with: {
      opportunity: {
        columns: {
          id: true,
          title: true,
          kind: true,
          status: true,
          seats: true,
          takenAt: true,
          createdAt: true,
        },
      },
    },
    orderBy: [desc(partnerListing.createdAt)],
  })
  const ids = rows.map((row) => row.opportunityId)
  const applications = ids.length
    ? await db
        .select({
          id: opportunityApplication.id,
          opportunityId: opportunityApplication.opportunityId,
          stage: opportunityApplication.stage,
          stageChangedAt: opportunityApplication.stageChangedAt,
        })
        .from(opportunityApplication)
        .where(
          and(
            inArray(opportunityApplication.opportunityId, ids),
            // A partner is a real organisation: it never counts a /demo
            // persona's interest or answers for a simulated placement.
            residentIdInWorld(undefined, opportunityApplication.residentId),
          ),
        )
    : []
  const hostAnswered = applications.length
    ? new Set(
        (
          await db.query.trialCheckIn.findMany({
            where: and(
              inArray(
                trialCheckIn.applicationId,
                applications.map((a) => a.id),
              ),
              eq(trialCheckIn.respondent, 'HOST'),
            ),
            columns: { applicationId: true },
          })
        ).map((row) => row.applicationId),
      )
    : new Set<string>()

  return rows.map((row) => {
    const listing = row.opportunity as unknown as {
      id: string
      title: string
      kind: string
      status: string
      seats: number | null
      takenAt: Date | null
      createdAt: Date
    }
    const mine = applications.filter((a) => a.opportunityId === listing.id)
    const stages = mine.map((a) => a.stage as ApplicationStageId)
    return {
      ...listing,
      interestCount: mine.filter((a) => isActiveStage(a.stage as ApplicationStageId)).length,
      open: listing.status === 'PUBLISHED' && isOpenForNewPeople(listing, stages),
      started: mine
        .filter((a) => a.stage === 'STARTED')
        .map((a) => ({
          applicationId: a.id,
          startedAt: a.stageChangedAt,
          answered: hostAnswered.has(a.id),
        })),
    }
  })
}

/** Self-reported applications made elsewhere, newest first, for the coach's review. */
export async function recentExternalApplications(viewer: WorldViewer, limit = 50) {
  return db.query.externalApplication.findMany({
    where: residentIdInWorld(viewer, externalApplication.residentId),
    columns: { id: true, employer: true, position: true, appliedOn: true },
    with: { resident: { columns: RESIDENT_NAME_SELECT } },
    orderBy: [desc(externalApplication.appliedOn), desc(externalApplication.createdAt)],
    limit,
  })
}

/** The listing whose correction has waited longest: where the count leads. */
export async function oldestPendingCorrection(viewer: WorldViewer): Promise<string | null> {
  const row = await db.query.listingCorrection.findFirst({
    where: and(eq(listingCorrection.status, 'PENDING'), correctionInWorld(viewer)),
    columns: { opportunityId: true },
    orderBy: [asc(listingCorrection.createdAt)],
  })
  return row?.opportunityId ?? null
}

/** Pending corrections across the board — a number the coach should see. */
export async function pendingCorrectionCount(viewer: WorldViewer): Promise<number> {
  return db.$count(
    listingCorrection,
    and(eq(listingCorrection.status, 'PENDING'), correctionInWorld(viewer)),
  )
}
