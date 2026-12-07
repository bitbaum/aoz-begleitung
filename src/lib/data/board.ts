/**
 * Board queries for the S1 tables. I/O only — the rules live in
 * `lib/opportunities/*` and `lib/config/work-permits.ts`.
 */

import { and, desc, eq, inArray } from 'drizzle-orm'
import {
  clientFoundListing,
  clientPermit,
  db,
  externalApplication,
  listingCorrection,
  opportunityApplication,
  partnerLink,
  partnerListing,
  trialCheckIn,
} from '@/lib/db'
import { permitLetterFromClientPermit, type ClientPermitLetter } from '@/lib/config/work-permits'
import { isActiveStage, isOpenForNewPeople } from '@/lib/opportunities/pipeline'
import { RESIDENT_NAME_SELECT, residentName, type NamedResident } from '@/lib/utils/resident-name'
import type { ApplicationStageId } from '@/lib/config/opportunities'

/**
 * The client's OWN permit letter, if they entered one — used ONLY to prefill
 * the letter on their own board view, which they can change. Never read for a
 * decision: `never-an-input-to-a-decision.test.ts` keeps it out of the rules.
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
  const rows = await db.query.clientFoundListing.findMany({
    where: eq(clientFoundListing.residentId, residentId),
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
export async function listingSource(opportunityId: string) {
  const [found, partner] = await Promise.all([
    db.query.clientFoundListing.findFirst({
      where: eq(clientFoundListing.opportunityId, opportunityId),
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
export async function foundPhoto(opportunityId: string) {
  const row = await db.query.clientFoundListing.findFirst({
    where: eq(clientFoundListing.opportunityId, opportunityId),
    columns: { photo: true, photoMimeType: true },
  })
  return row?.photo && row.photoMimeType ? { bytes: row.photo, mimeType: row.photoMimeType } : null
}

/** Which of these listings came from a client or a partner — for list chips. */
export async function listingSources(ids: readonly string[]) {
  const out = new Map<string, 'CLIENT' | 'PARTNER'>()
  if (ids.length === 0) return out
  const [found, partner] = await Promise.all([
    db.query.clientFoundListing.findMany({
      where: inArray(clientFoundListing.opportunityId, [...ids]),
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
export async function listingFeedback(opportunityId: string) {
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
      .where(eq(opportunityApplication.opportunityId, opportunityId))
      .orderBy(desc(trialCheckIn.createdAt)),
    db.query.listingCorrection.findMany({
      where: eq(listingCorrection.opportunityId, opportunityId),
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
        .where(inArray(opportunityApplication.opportunityId, ids))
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
export async function recentExternalApplications(limit = 50) {
  return db.query.externalApplication.findMany({
    columns: { id: true, employer: true, position: true, appliedOn: true },
    with: { resident: { columns: RESIDENT_NAME_SELECT } },
    orderBy: [desc(externalApplication.appliedOn), desc(externalApplication.createdAt)],
    limit,
  })
}

/** Pending corrections across the board — a number the coach should see. */
export async function pendingCorrectionCount(): Promise<number> {
  return db.$count(listingCorrection, eq(listingCorrection.status, 'PENDING'))
}
