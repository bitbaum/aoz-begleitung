'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { requirePermission } from '@/lib/auth'
import { getResidentCookie } from '@/lib/portal-auth'
import {
  availableTransitions,
  clientAnswerPending,
  evidenceForStartedApplication,
  parseClientAnswer,
  stageAfterClientAnswer,
  type ClientAnswerId,
  isOpenForNewPeople,
  losesPlace,
  mayAttachPeople,
  stageChangeRefusal,
} from '@/lib/opportunities/pipeline'
import { OPPORTUNITIES_ADMIN_LABELS as ADMIN_LABELS } from '@/lib/constants/labels/opportunities'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { notifyStaff } from '@/lib/email/service'
import { tellClient } from '@/lib/notices/client'
import {
  foldTaskMix,
  TASK_MIX_TASKS,
  taskMixFieldName,
  type TaskMixTaskId,
} from '@/lib/config/task-mix'
import { opportunityInterestNotification } from '@/lib/email/templates'
import {
  clientFoundListing,
  db,
  isUniqueViolation,
  learningRecord,
  opportunity as opportunityTable,
  opportunityApplication,
  resident as residentTable,
  type Opportunity,
} from '@/lib/db'
import {
  ApplicationCreateSchema,
  ApplicationStageChangeSchema,
  OpportunityInputSchema,
  OpportunityUpdateSchema,
  ValidationError,
  validateFormData,
} from '@/lib/validation'
import {
  APPLICATION_STAGE_ACTION_LABELS,
  APPLICATION_STAGE_LABELS,
  APPLICATION_STAGES,
  APPLICATIONS_REVIEW_PATH,
  isWorkKind,
  permitRequirementIsStated,
  type OpportunityStatusId,
} from '@/lib/config/opportunities'
import {
  localesNeedingTranslation,
  type ListingTranslations,
} from '@/lib/opportunities/translation'
import { portalLocaleIds, translateListing } from '@/lib/opportunities/translate'
import type { LocaleId } from '@/lib/i18n/locales'
import { parseEndReason } from '@/lib/opportunities/trial'
import { directoryEntryExists } from '@/lib/data/opportunities'
import {
  assertInWorld,
  opportunityWorldFilter,
  opportunityInWorld,
  residentIdInWorld,
  residentInWorld,
  viewerWorld,
  WorldMismatchError,
} from '@/lib/simulation/world'

/**
 * Offers and applications belong to one world. The server assigns a new
 * listing's world from the authenticated staff row; request data cannot
 * select it. Every mutation checks both the applicant and listing.
 */

/** The directory link must name an entry that exists (the schema checks its shape). */
async function directoryRefusal(
  id: string | null | undefined,
): Promise<OpportunityFormState | null> {
  if (!id || (await directoryEntryExists(id))) return null
  return {
    error: ADMIN_LABELS.directoryEntryUnknown,
    fieldErrors: { directoryEntryId: [ADMIN_LABELS.directoryEntryUnknown] },
  }
}

/** Delete the photo of a found notice — it is read once, not kept. */
async function clearFoundPhoto(opportunityId: string): Promise<void> {
  try {
    await db
      .update(clientFoundListing)
      .set({ photo: null, photoMimeType: null })
      .where(eq(clientFoundListing.opportunityId, opportunityId))
  } catch (error) {
    logger.errorWithCause('Failed to clear a found photo', error, { opportunityId })
  }
}

/** The place is off the board: everyone still hoping for it learns that. */
async function tellPlaceGone(opportunityId: string): Promise<void> {
  try {
    const waiting = await db.query.opportunityApplication.findMany({
      where: and(
        eq(opportunityApplication.opportunityId, opportunityId),
        inArray(
          opportunityApplication.stage,
          APPLICATION_STAGES.filter((stage) => losesPlace('ARCHIVED', stage)),
        ),
      ),
      columns: { id: true, residentId: true },
    })
    for (const row of waiting) await tellClient(row.residentId, 'PLACE', row.id)
  } catch (error) {
    logger.errorWithCause('Failed to tell clients a place is gone', error, { opportunityId })
  }
}

function revalidateOpportunity(opportunityId?: string) {
  revalidatePath('/opportunities')
  revalidatePath(APPLICATIONS_REVIEW_PATH)
  revalidatePath('/learning')
  if (opportunityId) {
    revalidatePath(`/opportunities/${opportunityId}`)
    revalidatePath(`/opportunities/${opportunityId}/edit`)
  }
}

/**
 * Bring a published listing's translations up to date with its German.
 *
 * Called through `after`: the coach moves on at once instead of waiting for a
 * model to write six languages, and Next keeps the work alive past the response
 * (a plainly detached promise could be cut off with it). Until it is done, a
 * reader sees the German.
 *
 * BEST EFFORT, ALWAYS. A model that is down or rate-limited costs a resident a
 * translation; a publish that failed because of it would cost every resident
 * the listing. So this swallows everything and the callers ignore it — the
 * German still renders, and the next edit or re-publish tries again.
 */
async function refreshTranslations(opportunityId: string): Promise<void> {
  try {
    const listing = await db.query.opportunity.findFirst({
      where: eq(opportunityTable.id, opportunityId),
      columns: {
        status: true,
        title: true,
        description: true,
        requirementNote: true,
        schedule: true,
        typicalDay: true,
        translations: true,
      },
    })
    // Drafts and archived listings are on nobody's portal, so translating them
    // would spend calls on text that may never be read and will likely change.
    if (!listing || listing.status !== 'PUBLISHED') return

    const existing = (listing.translations ?? null) as ListingTranslations | null
    const wanted = localesNeedingTranslation(listing, existing, portalLocaleIds())
    if (wanted.length === 0) return

    const translations = await translateListing(listing, wanted as LocaleId[], existing)

    await db
      .update(opportunityTable)
      .set({ translations })
      .where(eq(opportunityTable.id, opportunityId))
  } catch (error) {
    logger.errorWithCause('Failed to refresh listing translations', error, { opportunityId })
  }
}

/** Empty strings from a form are absent values, not blank ones. */
function nullifyBlanks<T extends Record<string, unknown>>(data: T): T {
  const out = { ...data }
  for (const key of Object.keys(out) as (keyof T)[]) {
    if (out[key] === '') out[key] = null as T[keyof T]
  }
  return out
}

/**
 * The listing's columns: blanks as null, and the per-task form fields folded
 * into the one `taskMix` column. A task left empty is NOT KNOWN and is simply
 * absent — it is never stored as "not part of the work".
 */
function listingColumns<T extends Record<string, unknown>>(data: T) {
  const columns: Record<string, unknown> = { ...nullifyBlanks(data) }
  for (const task of TASK_MIX_TASKS) delete columns[taskMixFieldName(task)]
  return {
    ...(columns as Omit<T, `taskMix_${TaskMixTaskId}`>),
    taskMix: foldTaskMix(data),
  }
}

/**
 * What the form gets back when a save does not go through.
 *
 * ## The bug this exists to end
 *
 * `validateFormData` throws a `ValidationError` carrying a carefully written
 * German sentence. Nothing caught it, so it reached Next's error boundary and
 * the coach saw "Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut." —
 * and the form was gone, taking every field with it.
 *
 * Observed live on 2026-09-04 while posting a real AOZ vacancy: publishing an
 * Arbeitsstelle whose Bewilligungsweg was still the `NONE` default correctly
 * hit the work-permit gate, and the one message that would have told the coach
 * what to do next ("... Sonst als Entwurf speichern und mit der Sozialarbeit
 * klären") was replaced by a shrug. Adding AI fill made the loss far worse:
 * fourteen fields, gone.
 *
 * So a failed save now RETURNS. The form is a client component holding every
 * value in its own store, so returning — rather than throwing — leaves that
 * store untouched and the coach edits one field instead of starting again.
 */
export interface OpportunityFormState {
  error?: string
  /** Keyed by field name, so a future version can mark the offending input. */
  fieldErrors?: Record<string, string[] | undefined>
}

function isBlankField(formData: FormData, key: string): boolean {
  const value = formData.get(key)
  return typeof value !== 'string' || value.trim() === ''
}

/** Every save path shares this, so no caller has to remember to catch. */
function toFormState(error: unknown, fallback: string): OpportunityFormState {
  if (error instanceof ValidationError) {
    return { error: error.message, fieldErrors: error.fieldErrors }
  }
  return { error: error instanceof Error ? error.message : fallback }
}

export async function createOpportunity(
  _previous: OpportunityFormState,
  formData: FormData,
): Promise<OpportunityFormState> {
  const user = await requirePermission('opportunities:write')

  let data
  try {
    data = validateFormData(OpportunityInputSchema, formData)
  } catch (error) {
    return toFormState(error, 'Einsatzplatz konnte nicht erstellt werden')
  }
  const directoryProblem = await directoryRefusal(data.directoryEntryId)
  if (directoryProblem) return directoryProblem

  let created
  try {
    const [row] = await db
      .insert(opportunityTable)
      .values({
        ...listingColumns(data),
        isSimulated: viewerWorld(user),
        createdByUserId: user.id,
        updatedByUserId: user.id,
      })
      .returning()
    created = row

    await logAudit({
      action: 'CREATE',
      entity: 'OPPORTUNITY',
      entityId: created.id,
      userId: user.id,
      changes: { title: data.title, kind: data.kind, status: data.status },
    })
  } catch (error) {
    logger.errorWithCause('Failed to create opportunity', error, { title: data.title })
    throw new Error('Einsatzplatz konnte nicht erstellt werden')
  }

  after(() => refreshTranslations(created.id))
  revalidateOpportunity(created.id)
  redirect(`/opportunities/${created.id}`)
}

export async function updateOpportunity(
  _previous: OpportunityFormState,
  formData: FormData,
): Promise<OpportunityFormState> {
  const user = await requirePermission('opportunities:write')

  let parsed
  try {
    parsed = validateFormData(OpportunityUpdateSchema, formData)
    await assertInWorld(user, { opportunityIds: [parsed.id] })
  } catch (error) {
    return toFormState(error, 'Einsatzplatz konnte nicht aktualisiert werden')
  }
  const { id, ...data } = parsed
  const directoryProblem = await directoryRefusal(data.directoryEntryId)
  if (directoryProblem) return directoryProblem

  let wasPublished = false
  try {
    const before = await db.query.opportunity.findFirst({
      where: and(eq(opportunityTable.id, id), opportunityWorldFilter(user)),
      columns: { status: true },
    })
    wasPublished = before?.status === 'PUBLISHED'
    const [updated] = await db
      .update(opportunityTable)
      .set({ ...listingColumns(data), updatedByUserId: user.id })
      .where(and(eq(opportunityTable.id, id), opportunityWorldFilter(user)))
      .returning({ id: opportunityTable.id })
    // No such row is an error, not a silent success.
    if (!updated) throw new Error('Einsatzplatz nicht gefunden')

    await logAudit({
      action: 'UPDATE',
      entity: 'OPPORTUNITY',
      entityId: id,
      userId: user.id,
      changes: data,
    })
  } catch (error) {
    logger.errorWithCause('Failed to update opportunity', error, { opportunityId: id })
    throw new Error('Einsatzplatz konnte nicht aktualisiert werden')
  }

  // The same promise as the publish and archive buttons: once decided, the
  // client's photo of the notice is gone.
  if (data.status !== 'DRAFT') await clearFoundPhoto(id)
  if (wasPublished && data.status !== 'PUBLISHED') after(() => tellPlaceGone(id))

  // After the write, so the hash is computed over the text as saved. Editing
  // the German invalidates the stored translations by hash, and this is what
  // replaces them — otherwise the listing would fall back to German silently
  // and stay that way until somebody happened to re-publish it.
  after(() => refreshTranslations(id))
  revalidateOpportunity(id)
  redirect(`/opportunities/${id}`)
}

async function setStatus(opportunityId: string, status: OpportunityStatusId): Promise<void> {
  const user = await requirePermission('opportunities:write')
  await assertInWorld(user, { opportunityIds: [opportunityId] })

  // The same rule the form enforces, applied to the button that skips the
  // form. Publishing from a list view never runs OpportunityInputSchema, so
  // without this a work listing saved as a draft with permitRequirement NONE
  // could go live one click later still claiming no authorisation is needed —
  // the gate would exist and be trivially walked around.
  if (status === 'PUBLISHED') {
    const existing = await db.query.opportunity.findFirst({
      where: and(eq(opportunityTable.id, opportunityId), opportunityWorldFilter(user)),
      columns: { kind: true, permitRequirement: true },
    })
    if (!existing) throw new Error('Einsatzplatz nicht gefunden')
    if (!permitRequirementIsStated(existing.kind, existing.permitRequirement)) {
      throw new Error(
        'Für Arbeitsstellen und Praktika muss der Bewilligungsweg angegeben sein, ' +
          'bevor der Eintrag veröffentlicht wird.',
      )
    }
  }

  try {
    const [updated] = await db
      .update(opportunityTable)
      .set({ status, updatedByUserId: user.id })
      .where(and(eq(opportunityTable.id, opportunityId), opportunityWorldFilter(user)))
      .returning({ id: opportunityTable.id })
    // No such row is an error, not a silent success.
    if (!updated) throw new Error('Einsatzplatz nicht gefunden')

    await logAudit({
      action: status === 'ARCHIVED' ? 'ARCHIVE' : 'UPDATE',
      entity: 'OPPORTUNITY',
      entityId: opportunityId,
      userId: user.id,
      changes: { status },
    })
  } catch (error) {
    logger.errorWithCause('Failed to change opportunity status', error, { opportunityId, status })
    throw new Error('Stand konnte nicht geändert werden')
  }

  // A photo a client sent of a notice has done its job once the coach decided:
  // minimum data, so it is deleted on publish or archive.
  if (status !== 'DRAFT') await clearFoundPhoto(opportunityId)
  if (status === 'ARCHIVED') after(() => tellPlaceGone(opportunityId))

  // Only does anything when the listing is now PUBLISHED and something is
  // missing — publishing a draft is the usual case, and archiving costs
  // nothing because the helper returns immediately.
  after(() => refreshTranslations(opportunityId))
  revalidateOpportunity(opportunityId)
}

export async function publishOpportunity(opportunityId: string): Promise<void> {
  await setStatus(opportunityId, 'PUBLISHED')
}

/**
 * The edit page's «Veröffentlichen» button.
 *
 * `publishOpportunity` keeps throwing — it is the server-side guard and its
 * refusal is pinned by `work-permit-gate.test.ts`. But a throw reaching a
 * button renders the same shrug as above, so this wraps it and sends the
 * reason back to the page as a URL param.
 *
 * The fallible work is in its own function so that `redirect()` — which works
 * by throwing — is never called inside the `try` that would catch it. Same
 * split as `expressInterest` on the portal side.
 */
async function tryPublish(opportunityId: string): Promise<string | null> {
  try {
    await setStatus(opportunityId, 'PUBLISHED')
    return null
  } catch (error) {
    return error instanceof Error ? error.message : 'Veröffentlichen nicht möglich'
  }
}

export async function publishOpportunityFromEdit(opportunityId: string): Promise<void> {
  await publishFromPage(opportunityId, `/opportunities/${opportunityId}/edit`)
}

/**
 * The same button on the listing itself. A draft's detail page said
 * «Erst veröffentlichen, dann Personen zuordnen» and offered no way to do so
 * short of opening the edit form. A refusal comes back to THIS page, beside
 * the button that was pressed.
 */
export async function publishOpportunityFromDetail(opportunityId: string): Promise<void> {
  await publishFromPage(opportunityId, `/opportunities/${opportunityId}`)
}

async function publishFromPage(opportunityId: string, refusalPath: string): Promise<void> {
  const failure = await tryPublish(opportunityId)
  redirect(
    failure
      ? `${refusalPath}?error=${encodeURIComponent(failure)}`
      : `/opportunities/${opportunityId}`,
  )
}

export async function archiveOpportunity(opportunityId: string): Promise<void> {
  await setStatus(opportunityId, 'ARCHIVED')
}

/**
 * What an applicant control gets back. Same contract as `OpportunityFormState`
 * and for the same reason: a refusal here ("not published yet", "that step
 * does not follow this one") is a sentence the coach must read and act on, and
 * a thrown one is replaced by the error boundary's shrug.
 */
export type ApplicationActionState = OpportunityFormState

/**
 * Put a person forward for a listing.
 *
 * Refused unless the listing is PUBLISHED. Observed live on 2026-10-01: a
 * client was attached to a DRAFT job — one whose permit route nobody had
 * settled — and moved along it as if it were on offer.
 */
export async function addApplicant(
  _previous: ApplicationActionState,
  formData: FormData,
): Promise<ApplicationActionState> {
  const user = await requirePermission('opportunities:write')

  // Both pickers start EMPTY on purpose (a pre-selected first name attached
  // whoever sorted first — live, Max). An unchosen field is the user's to
  // fix, so it is named and returned, never a generic validation shrug.
  if (isBlankField(formData, 'residentId')) {
    return {
      error: ADMIN_LABELS.refusals.choosePerson,
      fieldErrors: { residentId: [ADMIN_LABELS.refusals.choosePerson] },
    }
  }
  if (isBlankField(formData, 'opportunityId')) {
    return {
      error: ADMIN_LABELS.refusals.choosePlace,
      fieldErrors: { opportunityId: [ADMIN_LABELS.refusals.choosePlace] },
    }
  }

  let data
  try {
    data = validateFormData(ApplicationCreateSchema, formData)
    await assertInWorld(user, {
      residentIds: [data.residentId],
      opportunityIds: [data.opportunityId],
    })
  } catch (error) {
    return toFormState(error, ADMIN_LABELS.refusals.attachFailed)
  }

  const listing = await db.query.opportunity.findFirst({
    where: and(eq(opportunityTable.id, data.opportunityId), opportunityWorldFilter(user)),
    columns: { status: true },
  })
  if (!listing) return { error: ADMIN_LABELS.refusals.listingNotFound }
  if (!mayAttachPeople(listing.status)) {
    return { error: ADMIN_LABELS.refusals.attachNotPublished }
  }

  try {
    await db.insert(opportunityApplication).values({
      opportunityId: data.opportunityId,
      residentId: data.residentId,
      note: data.note || null,
      stage: 'INTERESTED',
      // Staff put this person forward. The resident portal will set
      // 'RESIDENT' for self-service interest in the next phase.
      createdBy: 'STAFF',
      supportedByUserId: user.id,
    })

    await logAudit({
      action: 'CREATE',
      entity: 'OPPORTUNITY_APPLICATION',
      entityId: data.opportunityId,
      userId: user.id,
      changes: { residentId: data.residentId, stage: 'INTERESTED' },
    })
  } catch (error) {
    // Already attached — a second tab, a double press. That IS the state the
    // coach asked for, so reporting a failure would be a lie.
    if (!isUniqueViolation(error)) {
      logger.errorWithCause('Failed to add applicant', error, {
        opportunityId: data.opportunityId,
        residentId: data.residentId,
      })
      return { error: ADMIN_LABELS.refusals.attachFailed }
    }
  }

  revalidateOpportunity(data.opportunityId)
  // Proposed from the dossier as often as from the listing.
  revalidatePath(`/residents/${data.residentId}`)
  return {}
}

/**
 * "Ich kümmere mich darum" — take up a request a resident raised, from the
 * Eingang, without opening the listing first.
 *
 * Claiming is exactly what ends `isAwaitingAnswer`: the row stays INTERESTED
 * (nothing about the application has been decided yet) but now names the
 * person answering it. Conditional on still being unclaimed, so two colleagues
 * pressing it in the same minute cannot silently overwrite each other — the
 * second press is a no-op and their Eingang simply no longer lists the row.
 */
export async function claimApplication(formData: FormData): Promise<void> {
  const user = await requirePermission('opportunities:write')
  const applicationId = formData.get('applicationId')
  if (typeof applicationId !== 'string' || applicationId === '') {
    throw new Error('Anfrage nicht gefunden')
  }
  const target = await db.query.opportunityApplication.findFirst({
    where: eq(opportunityApplication.id, applicationId),
    columns: { residentId: true, opportunityId: true },
  })
  if (
    !target ||
    !(await residentInWorld(user, target.residentId)) ||
    !(await opportunityInWorld(user, target.opportunityId))
  ) {
    throw new WorldMismatchError()
  }

  const [claimed] = await db
    .update(opportunityApplication)
    // From now on, not from the day it was sent: otherwise the portal asks to
    // follow up the moment somebody has answered. @see lib/opportunities/quiet.ts
    .set({ supportedByUserId: user.id, stageChangedAt: new Date() })
    .where(
      and(
        eq(opportunityApplication.id, applicationId),
        isNull(opportunityApplication.supportedByUserId),
      ),
    )
    .returning({
      opportunityId: opportunityApplication.opportunityId,
      residentId: opportunityApplication.residentId,
    })

  if (claimed) {
    await logAudit({
      action: 'UPDATE',
      entity: 'OPPORTUNITY_APPLICATION',
      entityId: applicationId,
      userId: user.id,
      changes: { supportedByUserId: user.id },
    })
    after(() => tellClient(claimed.residentId, 'PLACE', applicationId))
    revalidateOpportunity(claimed.opportunityId)
  }
  revalidatePath('/', 'layout')
}

/**
 * Move one thread along, and keep the evidence in step with it.
 *
 * Only along `APPLICATION_TRANSITIONS`, and only forward on a PUBLISHED
 * listing (`stageChangeRefusal`). Both refusals are RETURNED — the control
 * stays on screen with the reason beside it.
 *
 * Everything happens in ONE transaction. A LearningRecord written without its
 * back-link would be an orphan certificate that reappears on every later stage
 * change — the resident's dossier would slowly fill with duplicates of one
 * afternoon's work, and nothing would report an error.
 */
export async function changeApplicationStage(
  _previous: ApplicationActionState,
  formData: FormData,
): Promise<ApplicationActionState> {
  const user = await requirePermission('opportunities:write')

  let parsed
  try {
    parsed = validateFormData(ApplicationStageChangeSchema, formData)
  } catch (error) {
    return toFormState(error, ADMIN_LABELS.refusals.stageChangeFailed)
  }
  const { applicationId, stage, hours } = parsed
  // Why an engagement ended — about the place, never the person. Only kept on
  // a move to ENDED. @see lib/opportunities/trial.ts
  const endReason = stage === 'ENDED' ? parseEndReason(formData.get('endReason')) : null

  const application = await db.query.opportunityApplication.findFirst({
    where: eq(opportunityApplication.id, applicationId),
    with: { opportunity: true },
  })
  if (!application) return { error: ADMIN_LABELS.refusals.applicationNotFound }
  // Another world's thread does not exist for this viewer.
  if (
    !(await residentInWorld(user, application.residentId)) ||
    !(await opportunityInWorld(user, application.opportunityId))
  ) {
    return { error: ADMIN_LABELS.refusals.applicationNotFound }
  }

  // A double press, or a second tab that already did it: the thread is where
  // the coach wanted it, which is not an error worth a sentence.
  if (application.stage === stage) return {}

  // (`db.query`'s relation typing collapses to an untyped fallback for this
  // schema; at runtime `.opportunity` is one row.)
  const listing = application.opportunity as unknown as Opportunity
  const refusal = stageChangeRefusal(listing.status, application.stage, stage)
  if (refusal === 'ILLEGAL_TRANSITION') {
    return {
      error: ADMIN_LABELS.refusals.illegalTransition(
        APPLICATION_STAGE_LABELS[application.stage],
        APPLICATION_STAGE_LABELS[stage],
        availableTransitions(listing.status, application.stage).map(
          (next) => APPLICATION_STAGE_ACTION_LABELS[next],
        ),
      ),
    }
  }
  if (refusal === 'LISTING_NOT_PUBLISHED') {
    return { error: ADMIN_LABELS.refusals.listingNotPublished }
  }

  const now = new Date()

  try {
    await db.transaction(async (tx) => {
      let learningRecordId = application.learningRecordId

      // Generate the evidence exactly once. A coach correcting a misclick
      // back and forth through STARTED must not mint a record each time —
      // `learningRecordId` is unique, so the second insert would throw and
      // the stage move would fail for a reason nobody could act on.
      if (stage === 'STARTED' && !learningRecordId) {
        const [record] = await tx
          .insert(learningRecord)
          .values({
            residentId: application.residentId,
            ...evidenceForStartedApplication(listing, now, user.id),
          })
          .returning({ id: learningRecord.id })
        learningRecordId = record.id
      }

      // The total is only knowable when the engagement is over, which is why
      // it is asked for here and never derived from hoursPerWeek.
      if (stage === 'ENDED' && learningRecordId) {
        await tx
          .update(learningRecord)
          .set({
            status: 'COMPLETED',
            completedAt: now,
            ...(hours !== null ? { hours } : {}),
          })
          .where(eq(learningRecord.id, learningRecordId))
      }

      await tx
        .update(opportunityApplication)
        .set({
          stage,
          stageChangedAt: now,
          learningRecordId,
          supportedByUserId: application.supportedByUserId ?? user.id,
          ...(endReason ? { endReason } : {}),
          // Taken up again after the client's «no»: that answer is no longer
          // theirs, so a proposal asks them anew.
          ...(stage === 'INTERESTED' && application.residentAnswer === 'DECLINED'
            ? { residentAnswer: null, residentAnsweredAt: null }
            : {}),
        })
        .where(eq(opportunityApplication.id, applicationId))
    })

    await logAudit({
      action: 'UPDATE',
      entity: 'OPPORTUNITY_APPLICATION',
      entityId: applicationId,
      userId: user.id,
      changes: {
        from: application.stage,
        to: stage,
        ...(hours !== null ? { hours } : {}),
        ...(endReason ? { endReason } : {}),
      },
    })
  } catch (error) {
    logger.errorWithCause('Failed to change application stage', error, { applicationId, stage })
    return { error: ADMIN_LABELS.refusals.stageChangeFailed }
  }

  after(() => tellClient(application.residentId, 'PLACE', applicationId))
  revalidateOpportunity(application.opportunityId)
  return {}
}

/* ------------------------------------------------------------------ *
 * Resident self-service
 *
 * These share the tables above and NOTHING else. They are guarded by the
 * resident cookie, never by a staff permission, and they may only ever touch
 * the acting resident's own row — a resident holding an application id that is
 * not theirs must get the same answer as one holding an id that does not
 * exist.
 * ------------------------------------------------------------------ */

// Module-private on purpose: a `'use server'` file may export nothing but
// async functions, and every non-function export it grows fails the build
// while passing lint, tsc and the whole test suite.
const PORTAL_OPPORTUNITY_PATH = '/portal/opportunities'

/**
 * Outcomes the board can report back, as URL params.
 *
 * A string rather than a thrown error because every one of these is a normal
 * thing that can happen to a resident — the last seat went while they were
 * reading, staff pulled the listing — and none of them is a fault of theirs to
 * be shown a crash for.
 */
type PortalOutcome =
  | 'ok=interest'
  | 'ok=withdrawn'
  | 'ok=proposalAccepted'
  | 'ok=proposalDeclined'
  | 'error=unavailable'
  | 'error=full'
  | 'error=locked'
  | 'error=failed'

async function actingResidentId(): Promise<string | null> {
  const code = await getResidentCookie()
  if (!code) return null

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, code),
    columns: { id: true },
  })
  return resident?.id ?? null
}

/** All the fallible work, so `redirect()` never runs inside a `try`. */
async function recordInterest(opportunityId: string, residentId: string): Promise<PortalOutcome> {
  // The client's world: seats are counted among their own world only, and a
  // simulated client's tap never mails the real team.
  const self = await db.query.resident.findFirst({
    where: eq(residentTable.id, residentId),
    columns: { isSimulated: true },
  })
  const world = { isSimulated: self?.isSimulated === true }
  const opportunity = await db.query.opportunity.findFirst({
    where: and(eq(opportunityTable.id, opportunityId), opportunityWorldFilter(world)),
    with: {
      applications: {
        where: residentIdInWorld(world, opportunityApplication.residentId),
        columns: { stage: true },
      },
    },
  })

  // A DRAFT is a listing staff are still writing and an ARCHIVED one is over.
  // Neither is on the board, so arriving here means a stale page or a guessed
  // id — either way, nobody gets attached to a place that is not on offer.
  if (!opportunity || !mayAttachPeople(opportunity.status)) return 'error=unavailable'
  // Taken (all seats held, or marked taken by staff) is off the open board,
  // so arriving here means the last seat went while the page was open.
  if (
    !isOpenForNewPeople(
      opportunity,
      opportunity.applications.map((a) => a.stage),
    )
  )
    return 'error=full'

  try {
    await db.insert(opportunityApplication).values({
      opportunityId,
      residentId,
      stage: 'INTERESTED',
      // The resident put themselves forward. `supportedByUserId` stays null
      // on purpose: it is the honest record that nobody on the staff side has
      // picked this up yet, which is exactly what the queue is filtering for.
      createdBy: 'RESIDENT',
    })
  } catch (error) {
    // Already attached. That IS the state they asked for, so reporting a
    // failure would be a lie about a button that worked the first time.
    if (isUniqueViolation(error)) {
      return 'ok=interest'
    }
    logger.errorWithCause('Failed to record resident interest', error, { opportunityId })
    return 'error=failed'
  }

  await logAudit({
    action: 'CREATE',
    entity: 'OPPORTUNITY_APPLICATION',
    entityId: opportunityId,
    // No `userId`: no member of staff did this. The actor is named in the
    // payload instead, because an audit row that silently attributes a
    // resident's own choice to nobody reads as a system action.
    changes: { residentId, stage: 'INTERESTED', actor: 'RESIDENT' },
  })

  // Tell the desk that answers it. Not awaited: the client's tap must not wait
  // on a mail server, and a failed email must not undo an interest that was
  // recorded. Only a NEW row reaches here — a repeat tap returned above.
  if (!viewerWorld(world)) {
    const mail = opportunityInterestNotification({
      listingTitle: opportunity.title,
      isWork: isWorkKind(opportunity.kind),
    })
    notifyStaff(mail.subject, mail.html).catch((error) =>
      logger.errorWithCause('Failed to send interest notification', error, { opportunityId }),
    )
  }

  return 'ok=interest'
}

export async function expressInterest(formData: FormData): Promise<void> {
  const residentId = await actingResidentId()
  if (!residentId) redirect('/login')

  const opportunityId = String(formData.get('opportunityId') || '')
  const outcome: PortalOutcome = opportunityId
    ? await recordInterest(opportunityId, residentId)
    : 'error=unavailable'

  revalidatePath(PORTAL_OPPORTUNITY_PATH)
  revalidateOpportunity(opportunityId || undefined)
  redirect(`${PORTAL_OPPORTUNITY_PATH}?${outcome}`)
}

/**
 * Take back an interest you registered yourself.
 *
 * Untouched, the row simply goes. Once a coach has taken it up it is their
 * record too, so it stays, closed, saying that the client withdrew: deleting it
 * left the coach looking for somebody who had vanished from their list. Past
 * INTERESTED a conversation has happened; and a row staff created is their note that they suggested this
 * person, which is not the resident's to remove. Changing your mind later is a
 * thing you say to a person, not a row you delete — so those cases send you to
 * your team instead of failing silently.
 */
async function removeInterest(applicationId: string, residentId: string): Promise<PortalOutcome> {
  const application = await db.query.opportunityApplication.findFirst({
    where: eq(opportunityApplication.id, applicationId),
    columns: {
      id: true,
      residentId: true,
      opportunityId: true,
      createdBy: true,
      stage: true,
      supportedByUserId: true,
    },
  })

  // Same answer for "not yours" as for "does not exist": a distinguishable
  // response would confirm that some other resident holds this application.
  if (!application || application.residentId !== residentId) return 'error=unavailable'
  const self = await db.query.resident.findFirst({
    where: eq(residentTable.id, residentId),
    columns: { isSimulated: true },
  })
  if (!self || !(await opportunityInWorld(self, application.opportunityId)))
    return 'error=unavailable'
  if (application.createdBy !== 'RESIDENT' || application.stage !== 'INTERESTED') {
    return 'error=locked'
  }

  const untouched = and(
    eq(opportunityApplication.id, applicationId),
    eq(opportunityApplication.stage, 'INTERESTED'),
  )
  let removed = false
  try {
    if (!application.supportedByUserId) {
      // Still unclaimed at this very moment, or it is kept like a claimed one.
      const gone = await db
        .delete(opportunityApplication)
        .where(and(untouched, isNull(opportunityApplication.supportedByUserId)))
        .returning({ id: opportunityApplication.id })
      removed = gone.length > 0
    }
    if (!removed) {
      const now = new Date()
      const kept = await db
        .update(opportunityApplication)
        .set({
          stage: 'DECLINED',
          stageChangedAt: now,
          residentAnswer: 'DECLINED',
          residentAnsweredAt: now,
        })
        .where(untouched)
        .returning({ id: opportunityApplication.id })
      if (kept.length === 0) return 'error=locked'
    }
  } catch (error) {
    logger.errorWithCause('Failed to withdraw resident interest', error, { applicationId })
    return 'error=failed'
  }

  await logAudit({
    action: removed ? 'DELETE' : 'UPDATE',
    entity: 'OPPORTUNITY_APPLICATION',
    entityId: application.opportunityId,
    changes: { residentId, actor: 'RESIDENT' },
  })

  return 'ok=withdrawn'
}

/**
 * The client's answer to a proposal from their team.
 *
 * Only a STAFF row still at INTERESTED with no answer can be answered
 * (`clientAnswerPending`), and only by the client it names. Accepting keeps
 * the stage — the thread simply continues on the normal path with the team.
 * Declining moves it to DECLINED and records that the CLIENT said no, so
 * nobody later reads it as the place turning them down.
 *
 * Conditional on the row still being unanswered and at INTERESTED, so a coach
 * moving the thread in the same minute cannot be overwritten by a stale page.
 */
async function recordClientAnswer(
  applicationId: string,
  residentId: string,
  answer: ClientAnswerId,
): Promise<PortalOutcome> {
  const application = await db.query.opportunityApplication.findFirst({
    where: eq(opportunityApplication.id, applicationId),
    columns: {
      id: true,
      residentId: true,
      opportunityId: true,
      createdBy: true,
      stage: true,
      residentAnswer: true,
    },
  })

  if (!application || application.residentId !== residentId) return 'error=unavailable'
  const self = await db.query.resident.findFirst({
    where: eq(residentTable.id, residentId),
    columns: { isSimulated: true },
  })
  if (!self || !(await opportunityInWorld(self, application.opportunityId)))
    return 'error=unavailable'
  if (!clientAnswerPending(application)) return 'error=locked'
  // An answer about a place that is off the board would promise something
  // nobody can keep. @see losesPlace
  const listing = await db.query.opportunity.findFirst({
    where: eq(opportunityTable.id, application.opportunityId),
    columns: { status: true },
  })
  if (listing?.status !== 'PUBLISHED') return 'error=unavailable'

  const now = new Date()
  const nextStage = stageAfterClientAnswer(answer)
  try {
    const [updated] = await db
      .update(opportunityApplication)
      .set({
        residentAnswer: answer,
        residentAnsweredAt: now,
        ...(nextStage !== application.stage ? { stage: nextStage, stageChangedAt: now } : {}),
      })
      .where(
        and(
          eq(opportunityApplication.id, applicationId),
          eq(opportunityApplication.stage, 'INTERESTED'),
          isNull(opportunityApplication.residentAnswer),
        ),
      )
      .returning({ id: opportunityApplication.id })
    if (!updated) return 'error=locked'
  } catch (error) {
    logger.errorWithCause('Failed to record client answer', error, { applicationId })
    return 'error=failed'
  }

  await logAudit({
    action: 'UPDATE',
    entity: 'OPPORTUNITY_APPLICATION',
    entityId: applicationId,
    changes: {
      residentId,
      actor: 'RESIDENT',
      residentAnswer: answer,
      ...(nextStage !== application.stage ? { from: application.stage, to: nextStage } : {}),
    },
  })

  return answer === 'ACCEPTED' ? 'ok=proposalAccepted' : 'ok=proposalDeclined'
}

export async function answerProposal(formData: FormData): Promise<void> {
  const residentId = await actingResidentId()
  if (!residentId) redirect('/login')

  const applicationId = String(formData.get('applicationId') || '')
  const answer = parseClientAnswer(String(formData.get('answer') || ''))
  const outcome: PortalOutcome =
    applicationId && answer
      ? await recordClientAnswer(applicationId, residentId, answer)
      : 'error=unavailable'

  revalidatePath(PORTAL_OPPORTUNITY_PATH)
  revalidatePath('/portal', 'layout')
  revalidateOpportunity()
  redirect(`${PORTAL_OPPORTUNITY_PATH}?${outcome}`)
}

export async function withdrawInterest(formData: FormData): Promise<void> {
  const residentId = await actingResidentId()
  if (!residentId) redirect('/login')

  const applicationId = String(formData.get('applicationId') || '')
  const outcome: PortalOutcome = applicationId
    ? await removeInterest(applicationId, residentId)
    : 'error=unavailable'

  revalidatePath(PORTAL_OPPORTUNITY_PATH)
  revalidatePath('/opportunities')
  redirect(`${PORTAL_OPPORTUNITY_PATH}?${outcome}`)
}
