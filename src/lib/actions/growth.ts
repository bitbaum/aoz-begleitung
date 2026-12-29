'use server'

import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import {
  CALL_FIELDS,
  callProposal,
  INTERVIEW_FIELDS,
  isCallOutcome,
  problemsOf,
  readInterview,
  stateOf,
  type GrowthEvent,
} from '@bitbaum/adminkit/growth'
import { eq } from 'drizzle-orm'
import { requirePermission, type AuthUser } from '@/lib/auth'
import { conversationGuide, deskLabel, isDesk } from '@/lib/config/conversations'
import { LETTER_PROBLEMS } from '@/lib/config/growth'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { db, growthEvent, growthProspect } from '@/lib/db'
import { sendEmail } from '@/lib/email'
import { EMAIL_CONFIG } from '@/lib/email/config'
import { escapeHtml } from '@/lib/email/escape'
import { accountEmailFor } from '@/lib/notifications/recipients'
import { prospects } from '@/lib/office/growth'
import { OFFICE_BASE } from '@/lib/office/office'
import { isSeller } from '@/lib/office/seller'
import { fromDatetimeLocalInput } from '@/lib/utils/local-time'

/**
 * What the seller can do about customers: add one, send ONE letter to one
 * person, and note what came of it. There is no way to write to several at
 * once (Swiss law asks for consent before advertising mail in bulk).
 */

export type GrowthResult = { ok: true } | { ok: false; error: string }

const GROWTH = `${OFFICE_BASE}/growth`
const text = (max: number) => z.string().trim().max(max)

async function requireSeller(): Promise<AuthUser> {
  const viewer = await requirePermission('system:configure')
  if (!(await isSeller(viewer))) notFound()
  return viewer
}

async function knownProspect(id: string) {
  return (await prospects()).find((prospect) => prospect.id === id)
}

async function note(
  viewer: AuthUser,
  prospectId: string,
  kind: GrowthEvent['kind'],
  data?: Record<string, string | number>,
) {
  await db.insert(growthEvent).values({ prospectId, kind, data, actorId: viewer.id })
}

const prospectSchema = z.object({
  organisation: text(160).min(2),
  contactRole: text(120).min(2),
  contactName: text(120),
  email: z.union([z.literal(''), z.email()]),
  why: text(500),
})

export async function addProspect(
  _previous: GrowthResult | null,
  formData: FormData,
): Promise<GrowthResult> {
  await requirePermission('system:configure')
  await requireSeller()
  const parsed = prospectSchema.safeParse(
    Object.fromEntries(
      ['organisation', 'contactRole', 'contactName', 'email', 'why'].map((name) => [
        name,
        String(formData.get(name) ?? '').trim(),
      ]),
    ),
  )
  if (!parsed.success) {
    return { ok: false, error: 'Bitte Organisation, Rolle und eine gültige E-Mail angeben.' }
  }
  const { organisation, contactRole, contactName, email, why } = parsed.data
  await db.insert(growthProspect).values({
    organisation,
    contactRole,
    contactName: contactName || null,
    email: email || null,
    why: why || null,
  })
  revalidatePath(GROWTH)
  return { ok: true }
}

const personSchema = z.object({
  contactName: text(120).min(2),
  organisation: text(160).min(2),
  desk: z.string().refine(isDesk),
  address: z.enum(['du', 'sie']),
  email: z.union([z.literal(''), z.email()]),
})

/** Somebody the seller knows: the invitation and the questions follow from what they work on. */
export async function addPerson(
  _previous: GrowthResult | null,
  formData: FormData,
): Promise<GrowthResult> {
  await requirePermission('system:configure')
  await requireSeller()
  const field = (name: string) => String(formData.get(name) ?? '').trim()
  const parsed = personSchema.safeParse({
    contactName: field('contactName'),
    organisation: field('organisation'),
    desk: field('desk'),
    address: field('address'),
    email: field('email'),
  })
  if (!parsed.success) return { ok: false, error: 'Bitte Name, Organisation und Aufgabe angeben.' }
  const { desk, email, ...rest } = parsed.data
  await db
    .insert(growthProspect)
    .values({ ...rest, desk, contactRole: deskLabel(desk), email: email || null })
  revalidatePath(OFFICE_BASE, 'layout')
  return { ok: true }
}

/** Take a person out again, with everything noted about them. */
export async function removePerson(id: string): Promise<void> {
  await requirePermission('system:configure')
  await requireSeller()
  await db.transaction(async (tx) => {
    const gone = await tx
      .delete(growthProspect)
      .where(eq(growthProspect.id, id))
      .returning({ id: growthProspect.id })
    // Only a person from the list: the demo's answers are in the same log.
    if (gone.length > 0) await tx.delete(growthEvent).where(eq(growthEvent.prospectId, id))
  })
  revalidatePath(OFFICE_BASE, 'layout')
}

const letterSchema = z.object({
  id: z.string().min(1).max(60),
  step: z.coerce.number().int().min(0).max(9),
  to: z.email(),
  subject: text(200).min(1),
  body: text(6000).min(1),
})

/** Send one letter, from the seller's own name, with the answer going to their own mailbox. */
export async function sendLetter(
  _previous: GrowthResult | null,
  formData: FormData,
): Promise<GrowthResult> {
  await requirePermission('system:configure')
  const viewer = await requireSeller()
  const parsed = letterSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, error: 'Bitte Adresse, Betreff und Text prüfen.' }
  const { id, step, to, subject, body } = parsed.data
  const person = await knownProspect(id)
  if (!person) return { ok: false, error: ERROR_MESSAGES.INVALID_REQUEST }
  // Somebody the seller knows is asked for a conversation, not sent a link.
  const [problem] = problemsOf({ subject, body }, { needsLink: !person.known })
  if (problem) return { ok: false, error: LETTER_PROBLEMS[problem] }

  // The page may be old: the same letter must not go out twice.
  const log = await db.query.growthEvent.findMany({
    where: (row, { eq }) => eq(row.prospectId, id),
  })
  const state = stateOf(
    log.map((row) => ({
      subject: `prospect:${id}`,
      kind: row.kind as GrowthEvent['kind'],
      at: row.at.toISOString(),
    })),
  )
  if (state.touches.length !== step) {
    return { ok: false, error: 'Diese Nachricht ist schon verschickt. Laden Sie die Seite neu.' }
  }

  const replyTo = await accountEmailFor({ kind: 'staff', id: viewer.id })
  const sent = await sendEmail(
    [to],
    subject,
    `<div style="white-space:pre-wrap;font:16px/1.5 system-ui,sans-serif">${escapeHtml(body)}</div>`,
    {
      text: body,
      // Never under the customer's own name, which is what this product sends as.
      from: `${viewer.name.replace(/["<>\r\n]/g, '')} <${EMAIL_CONFIG.fromAddress}>`,
      ...(replyTo ? { replyTo } : {}),
    },
  )
  if (!sent) {
    return {
      ok: false,
      error: 'Die E-Mail ging nicht hinaus. Kopieren Sie den Text und senden Sie ihn selbst.',
    }
  }
  await note(viewer, id, 'address', { email: to })
  await note(viewer, id, 'sent', { step, via: 'here', subject, body })
  revalidatePath(OFFICE_BASE, 'layout')
  redirect(`${GROWTH}?notice=sent#p-${id}`)
}

const MARKS = ['sent', 'replied', 'meeting', 'pilot', 'customer', 'snoozed', 'closed', 'reopened']
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000

/** Note what happened outside this page. */
export async function markProspect(formData: FormData): Promise<void> {
  await requirePermission('system:configure')
  const viewer = await requireSeller()
  const id = String(formData.get('id') ?? '')
  const kind = String(formData.get('kind') ?? '')
  if (!MARKS.includes(kind) || !(await knownProspect(id))) return
  const on = kind === 'meeting' ? fromDatetimeLocalInput(String(formData.get('on') ?? '')) : null
  const data: Record<string, string | number> | undefined = on
    ? { on: on.toISOString() }
    : kind === 'snoozed'
      ? { until: new Date(Date.now() + SNOOZE_MS).toISOString() }
      : kind === 'sent'
        ? { step: Number(formData.get('step')) || 0, via: 'elsewhere' }
        : undefined
  await note(viewer, id, kind as GrowthEvent['kind'], data)
  revalidatePath(OFFICE_BASE, 'layout')
  // Whoever one is working on stays open.
  redirect(`${GROWTH}?open=${encodeURIComponent(id)}#p-${id}`)
}

/** The end of a conversation: what they said, a note per question. */
export async function logInterview(formData: FormData): Promise<void> {
  await requirePermission('system:configure')
  const viewer = await requireSeller()
  const id = String(formData.get(INTERVIEW_FIELDS.id) ?? '')
  const person = await knownProspect(id)
  if (!person?.known) return
  const data = readInterview(formData, conversationGuide({ ...person.known, site: '' }))
  if (!data) return
  await note(viewer, id, 'interviewed', data)
  revalidatePath(OFFICE_BASE, 'layout')
  redirect(`${GROWTH}?notice=talked&open=${encodeURIComponent(id)}#p-${id}`)
}

/** The end of the phone guide: the call with its result, and what the result means for this organisation. */
export async function logCall(formData: FormData): Promise<void> {
  await requirePermission('system:configure')
  const viewer = await requireSeller()
  const id = String(formData.get(CALL_FIELDS.id) ?? '')
  const outcome = formData.get(CALL_FIELDS.outcome)
  if (!isCallOutcome(outcome) || !(await knownProspect(id))) return
  const said = String(formData.get(CALL_FIELDS.note) ?? '')
    .trim()
    .slice(0, 300)
  await note(viewer, id, 'called', { outcome, ...(said ? { note: said } : {}) })
  const until = String(formData.get(CALL_FIELDS.until) ?? '')
  const step = callProposal(outcome, new Date(), until || undefined)
  if (step.mark !== 'keep') {
    await note(viewer, id, step.mark, {
      via: 'call',
      ...(step.until ? { until: `${step.until}T00:00:00.000Z` } : {}),
    })
  }
  revalidatePath(OFFICE_BASE, 'layout')
  redirect(`${GROWTH}?notice=called&open=${encodeURIComponent(id)}#p-${id}`)
}
