'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { OFFICE_BASE } from '@/lib/office/office'
import { and, count, eq, isNull, ne, sql } from 'drizzle-orm'
import { MemoryStore, slidingWindow } from 'limitkit'
import { z } from 'zod'
import { FIELDS } from '@bitbaum/adminkit'
import { requirePermission } from '@/lib/auth'
import { resetAccess } from '@/lib/auth/access-reset'
import { getClientIp } from '@/lib/auth/rate-limit'
import { ASSIGNABLE_STAFF_ROLES, STAFF_SCOPES } from '@/lib/auth/role-policy'
import { logAudit } from '@/lib/audit'
import { presentationsFor } from '@/lib/config/presentations'
import { BRAND } from '@/lib/config/brand'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { db, presentationLink, presentationQuestion, user } from '@/lib/db'
import { sendEmail } from '@/lib/email'
import { escapeHtml } from '@/lib/email/escape'
import { logger } from '@/lib/logger'
import { isSeller } from '@/lib/office/seller'
import { inViewerWorld } from '@/lib/simulation/world'
import { idSchema } from '@/lib/validation/schemas'

/**
 * What the back office can change. Every action asks for `users:manage` or
 * `system:configure` again, whatever page showed the form: `office:read` opens
 * the screens (also for the demo Admin) and changes nothing.
 */

export type OfficeResult = { ok: true } | { ok: false; error: string }

const failed = (error: string): OfficeResult => ({ ok: false, error })

// ── Team ────────────────────────────────────────────────────────────────────

const colleagueSchema = z.object({
  id: idSchema,
  role: z.enum(ASSIGNABLE_STAFF_ROLES as [string, ...string[]]),
  scope: z.enum(STAFF_SCOPES),
  isSystemAdmin: z.boolean(),
})

async function colleague(id: string) {
  return db.query.user.findFirst({
    where: eq(user.id, id),
    columns: {
      id: true,
      role: true,
      scope: true,
      isSystemAdmin: true,
      active: true,
      isSimulated: true,
    },
  })
}

/** Somebody has to be left who can open this area. */
async function isLastAdmin(id: string): Promise<boolean> {
  const [others] = await db
    .select({ n: count() })
    .from(user)
    .where(
      and(
        ne(user.id, id),
        eq(user.active, true),
        eq(user.isSystemAdmin, true),
        eq(user.isSimulated, false),
      ),
    )
  return others.n === 0
}

/** Change what a colleague works on and may do. It applies from their next click. */
export async function updateColleague(input: unknown): Promise<OfficeResult> {
  const viewer = await requirePermission('users:manage')
  const parsed = colleagueSchema.safeParse(input)
  if (!parsed.success) return failed(ERROR_MESSAGES.INVALID_REQUEST)
  const { id, isSystemAdmin, scope } = parsed.data
  const role = ASSIGNABLE_STAFF_ROLES.find((known) => known === parsed.data.role)
  const target = await colleague(id)
  if (!role || !target || !inViewerWorld(viewer, target))
    return failed('Diese Person gibt es nicht mehr.')
  if (target.isSystemAdmin && !isSystemAdmin) {
    if (id === viewer.id) return failed('Das kann nur eine andere Person mit Verwaltungsrecht tun.')
    if (await isLastAdmin(id)) return failed('Mindestens eine Person muss verwalten können.')
  }
  await db.update(user).set({ role, scope, isSystemAdmin }).where(eq(user.id, id))
  await logAudit({
    action: 'UPDATE',
    entity: 'STAFF_USER',
    entityId: id,
    changes: {
      from: { role: target.role, scope: target.scope, isSystemAdmin: target.isSystemAdmin },
      to: { role, scope, isSystemAdmin },
    },
  })
  revalidatePath('/manage', 'layout')
  return { ok: true }
}

/**
 * End or restore a colleague's access. The row stays: their entries in files
 * keep their name. A session of a deactivated account ends with its next
 * request (`getCurrentUser` reads `active`).
 */
export async function setColleagueActive(id: string, active: boolean): Promise<OfficeResult> {
  const viewer = await requirePermission('users:manage')
  if (!idSchema.safeParse(id).success) return failed(ERROR_MESSAGES.INVALID_REQUEST)
  if (id === viewer.id) return failed('Den eigenen Zugang können Sie nicht beenden.')
  const target = await colleague(id)
  if (!target || !inViewerWorld(viewer, target)) return failed('Diese Person gibt es nicht mehr.')
  if (!active && target.isSystemAdmin && (await isLastAdmin(id))) {
    return failed('Mindestens eine Person muss verwalten können.')
  }
  await db
    .update(user)
    .set({ active: active === true })
    .where(eq(user.id, id))
  await logAudit({
    action: active ? 'RESTORE' : 'ARCHIVE',
    entity: 'STAFF_USER',
    entityId: id,
  })
  revalidatePath('/manage', 'layout')
  return { ok: true }
}

/**
 * Take every way in away from a colleague's account, so they can take it over
 * again with a new link: their address or phone is gone, or somebody else has
 * it. Never one's own, and never the only administrator's: nobody would be
 * left to hand out the new link.
 */
export async function resetColleagueAccess(id: string): Promise<OfficeResult> {
  const viewer = await requirePermission('users:manage')
  if (!idSchema.safeParse(id).success) return failed(ERROR_MESSAGES.INVALID_REQUEST)
  if (id === viewer.id) return failed('Den eigenen Zugang können Sie nicht zurücksetzen.')
  const target = await colleague(id)
  if (!target || !inViewerWorld(viewer, target)) return failed('Diese Person gibt es nicht mehr.')
  if (target.isSimulated) return failed('In der Demo gibt es keine echte Anmeldung.')
  if (target.isSystemAdmin && (await isLastAdmin(id))) {
    return failed('Mindestens eine Person muss verwalten können.')
  }
  try {
    await resetAccess('staff', id)
  } catch (error) {
    logger.errorWithCause('Resetting a staff access failed', error, { staffId: id })
    return failed(ERROR_MESSAGES.SAVE_ERROR)
  }
  await logAudit({
    action: 'UPDATE',
    entity: 'STAFF_USER',
    entityId: id,
    userId: viewer.id,
    reason: 'Zugang zurückgesetzt',
  })
  revalidatePath('/manage', 'layout')
  return { ok: true }
}

// ── Presentations ───────────────────────────────────────────────────────────

export async function createPresentationLink(formData: FormData): Promise<void> {
  const viewer = await requirePermission('system:configure')
  const presentation = presentationsFor(await isSeller(viewer)).find(
    ({ id }) => id === formData.get('presentation'),
  )
  const recipient = String(formData.get('recipient') ?? '').trim()
  if (!presentation || recipient.length < 2 || recipient.length > 120) {
    throw new Error(ERROR_MESSAGES.INVALID_REQUEST)
  }
  const [made] = await db
    .insert(presentationLink)
    .values({
      presentation: presentation.id,
      recipient,
      createdById: viewer.id,
      isSimulated: viewer.isSimulated === true,
    })
    .returning({ id: presentationLink.id })
  revalidatePath('/manage/presentations')
  redirect(`${OFFICE_BASE}/presentations?made=${made.id}`)
}

export async function revokePresentationLink(formData: FormData): Promise<void> {
  const viewer = await requirePermission('system:configure')
  const id = idSchema.parse(String(formData.get('id') ?? ''))
  await db
    .update(presentationLink)
    .set({ revokedAt: new Date() })
    .where(and(eq(presentationLink.id, id), eq(presentationLink.isSimulated, !!viewer.isSimulated)))
  revalidatePath('/manage/presentations')
}

const questionLimiter = slidingWindow({ limit: 5, windowMs: 60 * 60 * 1000 }, new MemoryStore())
const openingLimiter = slidingWindow({ limit: 60, windowMs: 60 * 60 * 1000 }, new MemoryStore())

async function liveLink(id: string) {
  if (!idSchema.safeParse(id).success) return undefined
  return db.query.presentationLink.findFirst({
    where: and(eq(presentationLink.id, id), isNull(presentationLink.revokedAt)),
    columns: { id: true, isSimulated: true },
  })
}

/** Counted by the reader's browser, so a mail program's link preview is not an opening. */
export async function recordPresentationOpening(id: string): Promise<void> {
  if (!openingLimiter.check(getClientIp({ headers: await headers() })).allowed) return
  const link = await liveLink(id)
  if (!link || link.isSimulated) return
  await db
    .update(presentationLink)
    .set({ openedCount: sql`${presentationLink.openedCount} + 1`, lastOpenedAt: new Date() })
    .where(eq(presentationLink.id, id))
}

const questionSchema = z.object({
  body: z.string().trim().min(3).max(2000),
  email: z.union([z.literal(''), z.email()]),
})

export async function askPresentationQuestion(
  linkId: string,
  _previous: OfficeResult | null,
  formData: FormData,
): Promise<OfficeResult> {
  const parsed = questionSchema.safeParse({
    body: formData.get('body') ?? '',
    email: String(formData.get('email') ?? '').trim(),
  })
  if (!parsed.success) return failed('Bitte schreiben Sie Ihre Frage und eine gültige E-Mail.')
  if (!questionLimiter.check(getClientIp({ headers: await headers() })).allowed) {
    return failed('Zu viele Fragen auf einmal. Bitte versuchen Sie es später noch einmal.')
  }
  const link = await liveLink(linkId)
  if (!link) return failed('Dieser Link gilt nicht mehr.')
  // The demo's links are known addresses; nobody writes into a demo from outside.
  if (link.isSimulated) return failed('Das ist eine Demo: Hier wird nichts verschickt.')
  await db
    .insert(presentationQuestion)
    .values({ linkId, body: parsed.data.body, email: parsed.data.email || null })
  return { ok: true }
}

// ── Inbox ───────────────────────────────────────────────────────────────────

const INBOX = `${OFFICE_BASE}/inbox`

async function questionInWorld(id: string, isSimulated: boolean) {
  const [row] = await db
    .select({ id: presentationQuestion.id, email: presentationQuestion.email })
    .from(presentationQuestion)
    .innerJoin(presentationLink, eq(presentationLink.id, presentationQuestion.linkId))
    .where(and(eq(presentationQuestion.id, id), eq(presentationLink.isSimulated, isSimulated)))
  return row
}

export async function replyToQuestion(formData: FormData): Promise<void> {
  const viewer = await requirePermission('system:configure')
  const id = idSchema.parse(String(formData.get(FIELDS.id) ?? ''))
  const body = String(formData.get(FIELDS.body) ?? '').trim()
  const row = await questionInWorld(id, viewer.isSimulated === true)
  if (!row?.email || body.length < 2) redirect(`${INBOX}?notice=failed`)
  const sent = await sendEmail(
    [row.email],
    `Ihre Frage zu ${BRAND.productName}`,
    `<p>${escapeHtml(body).replace(/\n/g, '<br>')}</p>`,
    { text: body },
  )
  if (!sent) {
    // Kept as the draft, so what was written is still in the field.
    await db
      .update(presentationQuestion)
      .set({ reply: body })
      .where(eq(presentationQuestion.id, id))
    redirect(`${INBOX}?notice=failed`)
  }
  const now = new Date()
  await db
    .update(presentationQuestion)
    .set({ reply: body, repliedAt: now, doneAt: now })
    .where(eq(presentationQuestion.id, id))
  revalidatePath('/manage', 'layout')
  redirect(`${INBOX}?notice=sent`)
}

export async function setQuestionDone(formData: FormData): Promise<void> {
  const viewer = await requirePermission('system:configure')
  const id = idSchema.parse(String(formData.get(FIELDS.id) ?? ''))
  if (!(await questionInWorld(id, viewer.isSimulated === true))) return
  await db
    .update(presentationQuestion)
    .set({ doneAt: formData.get(FIELDS.done) === '1' ? new Date() : null })
    .where(eq(presentationQuestion.id, id))
  revalidatePath('/manage', 'layout')
}
