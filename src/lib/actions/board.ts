'use server'

/**
 * Board actions (S1): a client's find, «I applied», the trial check-in, the
 * permit-letter preference — and the staff and partner halves of the same.
 *
 * Portal actions are guarded by the resident cookie and touch only the acting
 * resident's own rows; a foreign id gets the same answer as a missing one.
 * Partner actions are guarded by the partner token alone (no account) and
 * touch only listings that link brought. Staff actions need
 * `opportunities:write`.
 *
 * Offers and applications stay in their own world. Simulated client finds
 * create simulated drafts and never notify the real team. Partner links
 * remain real-only and cannot edit simulated listings.
 *
 * Module-private constants only: a 'use server' file may export nothing but
 * async functions (a non-function export passes tsc and fails the build).
 */

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, eq, isNull } from 'drizzle-orm'
import { requirePermission } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/auth/rate-limit'
import { getResidentCookie } from '@/lib/portal-auth'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { notifyStaff } from '@/lib/email/service'
import { incomingListingNotification } from '@/lib/email/templates'
import {
  clientFoundListing,
  db,
  externalApplication,
  isUniqueViolation,
  listingCorrection,
  opportunity as opportunityTable,
  opportunityApplication,
  partnerLink,
  partnerListing,
  resident as residentTable,
  trialCheckIn,
} from '@/lib/db'
import { isJobDeskKind } from '@/lib/config/opportunities'
import {
  draftListingColumns,
  extractionInstruction,
  foundInputProblem,
  type FoundInputProblem,
} from '@/lib/opportunities/found'
import { extractListingValues } from '@/lib/opportunities/extract'
import { isOpenForNewPeople, mayAttachPeople } from '@/lib/opportunities/pipeline'
import { getSupportLevel, mayApplyDirectly } from '@/lib/opportunities/support-level'
import {
  correctionText,
  needsCorrection,
  TRIAL_CONTINUE_ANSWERS,
  TRIAL_MATCH_ANSWERS,
  trialCheckInDue,
  type TrialContinueAnswer,
  type TrialMatchAnswer,
  type TrialRespondentId,
} from '@/lib/opportunities/trial'
import {
  issuePartnerLink,
  partnerPath,
  resolvePartnerLink,
} from '@/lib/opportunities/partner-links'
import { BOARD_PERMIT_COOKIE, BOARD_PERMIT_PARAM } from '@/lib/opportunities/board-filters'
import { parsePermitLetter } from '@/lib/config/work-permits'
import { getAppUrl } from '@/lib/config/app-url'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'
import {
  assertInWorld,
  opportunityWorldFilter,
  opportunityInWorld,
  assertRealWorldWriter,
  residentIdInWorld,
  residentInWorld,
  viewerWorld,
  WorldMismatchError,
  type WorldViewer,
} from '@/lib/simulation/world'

const BOARD_PATH = '/portal/opportunities'
const FOUND_PATH = '/portal/opportunities/new'
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60

async function actingResident(): Promise<{ id: string; isSimulated: boolean } | null> {
  const code = await getResidentCookie()
  if (!code) return null
  const row = await db.query.resident.findFirst({
    where: eq(residentTable.code, code),
    columns: { id: true, isSimulated: true },
  })
  return row ?? null
}

async function actingResidentId(): Promise<string | null> {
  return (await actingResident())?.id ?? null
}

/** The world a client belongs to, for counting seats among their own world. */
async function worldOfResident(residentId: string): Promise<WorldViewer> {
  const row = await db.query.resident.findFirst({
    where: eq(residentTable.id, residentId),
    columns: { isSimulated: true },
  })
  return { isSimulated: row?.isSimulated === true }
}

function field(formData: FormData, name: string, max = 4000): string {
  const value = formData.get(name)
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function revalidateBoard(opportunityId?: string) {
  revalidatePath(BOARD_PATH)
  revalidatePath('/opportunities')
  if (opportunityId) revalidatePath(`/opportunities/${opportunityId}`)
}

/** Tell the desk a draft is waiting. Never awaited by the caller's outcome. */
function notifyIncoming(
  listing: { id: string; title: string; kind: string },
  source: 'CLIENT' | 'PARTNER',
) {
  const mail = incomingListingNotification({
    listingId: listing.id,
    listingTitle: listing.title,
    source,
    isJobDesk: isJobDeskKind(listing.kind),
  })
  notifyStaff(mail.subject, mail.html).catch((error) =>
    logger.errorWithCause('Failed to send incoming listing notification', error, {
      opportunityId: listing.id,
    }),
  )
}

/* ------------------------------------------------------------------ *
 * Portal: the permit letter the reader chose
 * ------------------------------------------------------------------ */

/**
 * Remember the letter on this device and show the board with it. The reader's
 * own preference: `all` (or nothing) clears it.
 */
export async function chooseBoardPermit(formData: FormData): Promise<void> {
  const letter = parsePermitLetter(formData.get(BOARD_PERMIT_PARAM))
  const store = await cookies()
  store.set(BOARD_PERMIT_COOKIE, letter ?? 'all', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/portal',
    maxAge: ONE_YEAR_SECONDS,
  })
  // Keep every other filter the reader had chosen.
  const keep = new URLSearchParams()
  for (const [key, value] of formData.entries()) {
    if (key.startsWith('keep_') && typeof value === 'string' && value) {
      keep.set(key.slice(5), value)
    }
  }
  keep.set(BOARD_PERMIT_PARAM, letter ?? 'all')
  redirect(`${BOARD_PATH}?${keep.toString()}`)
}

/* ------------------------------------------------------------------ *
 * Portal: «Ich habe etwas gefunden»
 * ------------------------------------------------------------------ */

const FOUND_PROBLEM_PARAM: Record<FoundInputProblem, string> = {
  EMPTY: 'empty',
  BAD_URL: 'badUrl',
  TOO_LONG: 'tooLong',
  PHOTO_TOO_LARGE: 'photoTooLarge',
  PHOTO_TYPE: 'photoType',
}

async function saveFind(residentId: string, formData: FormData): Promise<string> {
  const url = field(formData, 'url', 600)
  const text = field(formData, 'text', 5000)
  const rawPhoto = formData.get('photo')
  const photo = rawPhoto instanceof File && rawPhoto.size > 0 ? rawPhoto : null

  const problem = foundInputProblem({
    url,
    text,
    photo: photo ? { size: photo.size, type: photo.type } : null,
  })
  if (problem) return `${FOUND_PATH}?error=${FOUND_PROBLEM_PARAM[problem]}`

  // A client can send a few finds a day; a loop cannot spend the AI budget.
  if (!consumeRateLimit(`board-found:${residentId}`).allowed) {
    return `${FOUND_PATH}?error=busy`
  }

  // Disclosed on the form and on /ki-datenschutz. Text and link only — a
  // photo is never sent to a model. @see lib/opportunities/extract.ts
  const { values, aiDrafted } = await extractListingValues(extractionInstruction({ url, text }))
  const world = await worldOfResident(residentId)
  const columns = {
    ...draftListingColumns(values, { sourceUrl: url || null, sourceText: text || null }),
    isSimulated: viewerWorld(world),
  }

  let created: { id: string; title: string; kind: string }
  try {
    const photoBytes = photo ? Buffer.from(await photo.arrayBuffer()) : null
    created = await db.transaction(async (tx) => {
      const [row] = await tx.insert(opportunityTable).values(columns).returning({
        id: opportunityTable.id,
        title: opportunityTable.title,
        kind: opportunityTable.kind,
      })
      await tx.insert(clientFoundListing).values({
        opportunityId: row.id,
        residentId,
        sourceUrl: url || null,
        sourceText: text || null,
        photo: photoBytes,
        photoMimeType: photo ? photo.type : null,
        aiDrafted,
      })
      return row
    })
  } catch (error) {
    logger.errorWithCause('Failed to save a found listing', error)
    return `${FOUND_PATH}?error=failed`
  }

  await logAudit({
    action: 'CREATE',
    entity: 'OPPORTUNITY',
    entityId: created.id,
    // A resident did this; named in the payload, as with self-service interest.
    changes: { source: 'CLIENT', residentId, aiDrafted, status: 'DRAFT' },
  })
  if (!viewerWorld(world)) notifyIncoming(created, 'CLIENT')
  return `${BOARD_PATH}?ok=found`
}

export async function submitFoundListing(formData: FormData): Promise<void> {
  const acting = await actingResident()
  if (!acting) redirect('/login')
  // The listing inherits the authenticated client's world in saveFind.
  const target = await saveFind(acting.id, formData)
  revalidateBoard()
  redirect(target)
}

/* ------------------------------------------------------------------ *
 * Portal: «Ich habe mich beworben»
 * ------------------------------------------------------------------ */

/**
 * One tap on a board listing: the client applied directly. Only for a client
 * who chose to search on their own (the contact is shown to them, nobody
 * else); recorded as an application at APPLIED so the coach's record is
 * complete without the coach typing it.
 */
async function recordAppliedOnBoard(residentId: string, opportunityId: string): Promise<string> {
  if (!mayApplyDirectly(await getSupportLevel(residentId))) return 'error=locked'

  // Seats are held per world: only this client's world counts towards full.
  const world = await worldOfResident(residentId)
  const listing = await db.query.opportunity.findFirst({
    where: and(eq(opportunityTable.id, opportunityId), opportunityWorldFilter(world)),
    with: {
      applications: {
        where: residentIdInWorld(world, opportunityApplication.residentId),
        columns: { stage: true, residentId: true },
      },
    },
  })
  if (!listing || !mayAttachPeople(listing.status)) return 'error=unavailable'

  const own = await db.query.opportunityApplication.findFirst({
    where: and(
      eq(opportunityApplication.opportunityId, opportunityId),
      eq(opportunityApplication.residentId, residentId),
    ),
    columns: { id: true, stage: true, createdBy: true },
  })

  const now = new Date()
  if (own) {
    // Their own interest, untouched by staff: it moves on to APPLIED. Anything
    // further along is already past "applied" and stays as it is.
    if (own.createdBy !== 'RESIDENT' || own.stage !== 'INTERESTED') return 'ok=applied'
    await db
      .update(opportunityApplication)
      .set({ stage: 'APPLIED', stageChangedAt: now })
      .where(
        and(eq(opportunityApplication.id, own.id), eq(opportunityApplication.stage, 'INTERESTED')),
      )
  } else {
    if (
      !isOpenForNewPeople(
        listing,
        listing.applications.map((a) => a.stage),
      )
    ) {
      return 'error=full'
    }
    try {
      await db.insert(opportunityApplication).values({
        opportunityId,
        residentId,
        stage: 'APPLIED',
        stageChangedAt: now,
        createdBy: 'RESIDENT',
      })
    } catch (error) {
      if (!isUniqueViolation(error)) {
        logger.errorWithCause('Failed to record a direct application', error, { opportunityId })
        return 'error=failed'
      }
    }
  }

  await logAudit({
    action: own ? 'UPDATE' : 'CREATE',
    entity: 'OPPORTUNITY_APPLICATION',
    entityId: opportunityId,
    changes: { residentId, stage: 'APPLIED', actor: 'RESIDENT', direct: true },
  })
  return 'ok=applied'
}

export async function logAppliedOnBoard(formData: FormData): Promise<void> {
  const residentId = await actingResidentId()
  if (!residentId) redirect('/login')
  const opportunityId = field(formData, 'opportunityId', 100)
  const outcome = opportunityId
    ? await recordAppliedOnBoard(residentId, opportunityId)
    : 'error=unavailable'
  revalidateBoard(opportunityId || undefined)
  redirect(`${BOARD_PATH}?${outcome}`)
}

/** Day only, and not in the future — an application made «tomorrow» is a typo. */
function appliedOnDay(raw: string, now: Date = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const day = new Date(`${raw}T12:00:00Z`)
  if (Number.isNaN(day.getTime()) || day.getTime() > now.getTime() + 24 * 60 * 60 * 1000) {
    return null
  }
  return raw
}

/** «Ich habe mich beworben bei …» — an application made elsewhere. Everyone may. */
export async function logExternalApplication(formData: FormData): Promise<void> {
  const residentId = await actingResidentId()
  if (!residentId) redirect('/login')

  const employer = field(formData, 'employer', 200)
  const position = field(formData, 'position', 200)
  const appliedOn = appliedOnDay(field(formData, 'appliedOn', 10))
  if (!employer || !appliedOn) redirect(`${BOARD_PATH}?error=appliedMissing#applied-elsewhere`)

  try {
    await db.insert(externalApplication).values({
      residentId,
      employer,
      position: position || null,
      appliedOn,
    })
  } catch (error) {
    logger.errorWithCause('Failed to record an external application', error)
    redirect(`${BOARD_PATH}?error=failed`)
  }
  await logAudit({
    action: 'CREATE',
    entity: 'RESIDENT',
    entityId: residentId,
    changes: { type: 'EXTERNAL_APPLICATION', actor: 'RESIDENT' },
  })
  revalidatePath(BOARD_PATH)
  redirect(`${BOARD_PATH}?ok=appliedElsewhere#applied-elsewhere`)
}

/* ------------------------------------------------------------------ *
 * Trial check-in — client (portal) and host (partner link)
 * ------------------------------------------------------------------ */

function parseCheckIn(formData: FormData) {
  const matches = field(formData, 'matchesDescription', 10)
  const carryOn = field(formData, 'wantsToContinue', 10)
  if (
    !(TRIAL_MATCH_ANSWERS as readonly string[]).includes(matches) ||
    !(TRIAL_CONTINUE_ANSWERS as readonly string[]).includes(carryOn)
  ) {
    return null
  }
  return {
    matchesDescription: matches as TrialMatchAnswer,
    wantsToContinue: carryOn as TrialContinueAnswer,
    listingWrong: formData.get('listingWrong') === 'on' || formData.get('listingWrong') === 'yes',
    note: field(formData, 'note', 1000) || null,
  }
}

/** Store one answer, and raise a correction when it says the listing is wrong. */
async function storeCheckIn(
  application: { id: string; opportunityId: string },
  respondent: TrialRespondentId,
  answer: NonNullable<ReturnType<typeof parseCheckIn>>,
): Promise<'ok' | 'duplicate' | 'failed'> {
  try {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(trialCheckIn)
        .values({ applicationId: application.id, respondent, ...answer })
        .returning({ id: trialCheckIn.id })
      if (needsCorrection(answer)) {
        await tx.insert(listingCorrection).values({
          opportunityId: application.opportunityId,
          checkInId: row.id,
          text: correctionText(respondent, answer.note),
        })
      }
    })
  } catch (error) {
    if (isUniqueViolation(error)) return 'duplicate'
    logger.errorWithCause('Failed to store a trial check-in', error, {
      applicationId: application.id,
    })
    return 'failed'
  }
  await logAudit({
    action: 'CREATE',
    entity: 'OPPORTUNITY_APPLICATION',
    entityId: application.id,
    changes: { type: 'TRIAL_CHECK_IN', respondent, ...answer, note: undefined },
  })
  return 'ok'
}

export async function submitClientCheckIn(formData: FormData): Promise<void> {
  const residentId = await actingResidentId()
  if (!residentId) redirect('/login')

  const applicationId = field(formData, 'applicationId', 100)
  const answer = parseCheckIn(formData)
  const application = applicationId
    ? await db.query.opportunityApplication.findFirst({
        where: eq(opportunityApplication.id, applicationId),
        columns: {
          id: true,
          residentId: true,
          opportunityId: true,
          stage: true,
          stageChangedAt: true,
        },
      })
    : null

  if (!application || application.residentId !== residentId) {
    redirect(`${BOARD_PATH}?error=unavailable`)
  }
  const self = await db.query.resident.findFirst({
    where: eq(residentTable.id, residentId),
    columns: { isSimulated: true },
  })
  if (!self || !(await opportunityInWorld(self, application.opportunityId)))
    redirect(`${BOARD_PATH}?error=unavailable`)
  if (!answer) redirect(`${BOARD_PATH}/check-in/${applicationId}?error=incomplete`)
  if (!trialCheckInDue(application, false)) redirect(`${BOARD_PATH}?error=locked`)

  const outcome = await storeCheckIn(application, 'CLIENT', answer)
  revalidateBoard(application.opportunityId)
  redirect(`${BOARD_PATH}?${outcome === 'failed' ? 'error=failed' : 'ok=checkIn'}`)
}

/* ------------------------------------------------------------------ *
 * Partner link (no account)
 * ------------------------------------------------------------------ */

export interface PartnerFormState {
  error?: string
  ok?: boolean
}

export async function submitPartnerListing(
  token: string,
  _previous: PartnerFormState,
  formData: FormData,
): Promise<PartnerFormState> {
  const link = await resolvePartnerLink(token)
  if (!link) return { error: B.partnerLinkInvalid }
  if (!consumeRateLimit(`partner-post:${link.id}`).allowed) return { error: B.partnerBusy }

  const values = Object.fromEntries(
    [...formData.entries()].filter(([, value]) => typeof value === 'string'),
  ) as Record<string, string>
  // The organisation is the link's — a partner posts for itself, not others.
  const columns = draftListingColumns({ ...values, organisation: link.organisation })
  if (!values.title?.trim() || !values.description?.trim()) {
    return { error: B.partnerTitleDescriptionRequired }
  }

  let created: { id: string; title: string; kind: string }
  try {
    created = await db.transaction(async (tx) => {
      const [row] = await tx.insert(opportunityTable).values(columns).returning({
        id: opportunityTable.id,
        title: opportunityTable.title,
        kind: opportunityTable.kind,
      })
      await tx.insert(partnerListing).values({ partnerLinkId: link.id, opportunityId: row.id })
      await tx
        .update(partnerLink)
        .set({ lastUsedAt: new Date() })
        .where(eq(partnerLink.id, link.id))
      return row
    })
  } catch (error) {
    logger.errorWithCause('Failed to save a partner listing', error, { partnerLinkId: link.id })
    return { error: B.partnerSaveFailed }
  }

  await logAudit({
    action: 'CREATE',
    entity: 'OPPORTUNITY',
    entityId: created.id,
    changes: { source: 'PARTNER', partnerLinkId: link.id, status: 'DRAFT' },
  })
  notifyIncoming(created, 'PARTNER')
  revalidateBoard()
  revalidatePath(partnerPath(token))
  return { ok: true }
}

/** The host's half of the trial check-in, through the partner link. */
export async function submitHostCheckIn(token: string, formData: FormData): Promise<void> {
  const link = await resolvePartnerLink(token)
  if (!link) redirect(`${partnerPath(token)}?error=invalid`)

  const applicationId = field(formData, 'applicationId', 100)
  const answer = parseCheckIn(formData)
  if (!answer) redirect(`${partnerPath(token)}?error=incomplete`)

  // Only a STARTED engagement on a listing THIS link brought.
  const application = applicationId
    ? await db.query.opportunityApplication.findFirst({
        where: eq(opportunityApplication.id, applicationId),
        columns: { id: true, opportunityId: true, stage: true, residentId: true },
      })
    : null
  // A partner is a real organisation: it never answers for a /demo placement.
  const real = application ? await residentInWorld(undefined, application.residentId) : false
  const owned = application
    ? await db.query.partnerListing.findFirst({
        where: and(
          eq(partnerListing.partnerLinkId, link.id),
          eq(partnerListing.opportunityId, application.opportunityId),
        ),
        columns: { id: true },
      })
    : null
  if (!application || !owned || !real || application.stage !== 'STARTED') {
    redirect(`${partnerPath(token)}?error=unavailable`)
  }

  const outcome = await storeCheckIn(application, 'HOST', answer)
  revalidatePath(`/opportunities/${application.opportunityId}`)
  redirect(`${partnerPath(token)}?${outcome === 'failed' ? 'error=failed' : 'ok=checkIn'}`)
}

/* ------------------------------------------------------------------ *
 * Staff
 * ------------------------------------------------------------------ */

/** Mark a place as taken (it leaves the open board), or open it again. */
export async function setListingTaken(opportunityId: string, taken: boolean): Promise<void> {
  const user = await requirePermission('opportunities:write')
  await assertInWorld(user, { opportunityIds: [opportunityId] })
  await db
    .update(opportunityTable)
    .set({ takenAt: taken ? new Date() : null, updatedByUserId: user.id })
    .where(and(eq(opportunityTable.id, opportunityId), opportunityWorldFilter(user)))
  await logAudit({
    action: 'UPDATE',
    entity: 'OPPORTUNITY',
    entityId: opportunityId,
    userId: user.id,
    changes: { taken },
  })
  revalidateBoard(opportunityId)
}

export interface PartnerLinkIssueState {
  error?: string
  link?: string
  organisation?: string
}

/** Issue a link for an organisation. The raw link is shown ONCE, here. */
export async function issuePartnerLinkAction(
  _previous: PartnerLinkIssueState,
  formData: FormData,
): Promise<PartnerLinkIssueState> {
  const user = await requirePermission('opportunities:write')
  if (viewerWorld(user)) return { error: new WorldMismatchError().message }
  const organisation = field(formData, 'organisation', 200)
  if (!organisation) return { error: B.partnerOrganisationRequired }

  const { id, token } = await issuePartnerLink(organisation, user.id)
  await logAudit({
    action: 'CREATE',
    entity: 'OPPORTUNITY',
    entityId: id,
    userId: user.id,
    changes: { type: 'PARTNER_LINK', organisation },
  })
  revalidatePath('/opportunities/partners')
  return { link: `${getAppUrl()}${partnerPath(token)}`, organisation }
}

export async function revokePartnerLink(linkId: string): Promise<void> {
  const user = await requirePermission('opportunities:write')
  assertRealWorldWriter(user)
  await db
    .update(partnerLink)
    .set({ revokedAt: new Date() })
    .where(and(eq(partnerLink.id, linkId), isNull(partnerLink.revokedAt)))
  await logAudit({
    action: 'UPDATE',
    entity: 'OPPORTUNITY',
    entityId: linkId,
    userId: user.id,
    changes: { type: 'PARTNER_LINK_REVOKED' },
  })
  revalidatePath('/opportunities/partners')
}

/**
 * The coach decides on a correction. Confirming leads straight to the edit
 * form, because a confirmed correction that nobody writes into the listing
 * would change nothing for the next person.
 */
export async function decideCorrection(
  correctionId: string,
  decision: 'CONFIRMED' | 'DISMISSED',
): Promise<void> {
  const user = await requirePermission('opportunities:write')
  // A correction belongs to the world of the check-in that raised it; one
  // without a check-in names nobody and counts as real.
  const correction = await db.query.listingCorrection.findFirst({
    where: eq(listingCorrection.id, correctionId),
    columns: { checkInId: true },
  })
  if (!correction) return
  const checkIn = correction.checkInId
    ? await db.query.trialCheckIn.findFirst({
        where: eq(trialCheckIn.id, correction.checkInId),
        columns: { applicationId: true },
      })
    : null
  const application = checkIn
    ? await db.query.opportunityApplication.findFirst({
        where: eq(opportunityApplication.id, checkIn.applicationId),
        columns: { residentId: true },
      })
    : null
  if (application) {
    if (!(await residentInWorld(user, application.residentId))) throw new WorldMismatchError()
  } else {
    assertRealWorldWriter(user)
  }
  const [row] = await db
    .update(listingCorrection)
    .set({ status: decision, reviewedByUserId: user.id, reviewedAt: new Date() })
    .where(and(eq(listingCorrection.id, correctionId), eq(listingCorrection.status, 'PENDING')))
    .returning({ opportunityId: listingCorrection.opportunityId })
  if (!row) return
  await logAudit({
    action: 'UPDATE',
    entity: 'OPPORTUNITY',
    entityId: row.opportunityId,
    userId: user.id,
    changes: { type: 'LISTING_CORRECTION', decision },
  })
  revalidateBoard(row.opportunityId)
  // The edit form is real staff's only (listings are shared real data).
  if (decision === 'CONFIRMED' && !viewerWorld(user)) {
    redirect(`/opportunities/${row.opportunityId}/edit`)
  }
}
