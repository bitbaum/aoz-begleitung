'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { rewriteDraft } from '@/lib/ai/drafts'
import { changeApplicationStage, claimApplication } from '@/lib/actions/opportunities'
import { takeGoal } from '@/lib/actions/goals'
import { logAudit } from '@/lib/audit'
import { getCurrentUser } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/auth/rate-limit'
import { AI_FORM_ERRORS } from '@/lib/constants/labels/ai-forms'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { LOCALES } from '@/lib/i18n'
import { logger } from '@/lib/logger'
import { appendMessage, getOrCreateThread } from '@/lib/messaging/queries'
import { MESSAGE_BODY_MAX_LENGTH } from '@/lib/messaging/thread'
import { putOff } from '@/lib/next/put-off'
import { prepareStep, type PreparedEffect } from '@/lib/prepared/load'
import { sameWork } from '@/lib/prepared/types'
import { DRAFT_WISHES } from '@/lib/prepared/wishes'

export type PreparedAnswer = { ok: true; message: string } | { ok: false; error: string }

/** The step comes back after this, unless something has happened. */
const ASK_AGAIN_DAYS = 7

const NOT_THERE_ANY_MORE = {
  ok: false,
  error: 'Das ist inzwischen erledigt. Bitte laden Sie die Seite neu.',
} as const

const stepId = z.string().min(3).max(200)
const messageSchema = z.object({
  stepId,
  text: z.string().trim().min(1).max(MESSAGE_BODY_MAX_LENGTH),
  translation: z.string().trim().max(MESSAGE_BODY_MAX_LENGTH).optional(),
})

async function askAgainLater(userId: string, id: string) {
  await Promise.all(sameWork(id).map((step) => putOff(userId, step, ASK_AGAIN_DAYS)))
}

function form(work: PreparedEffect): FormData {
  const data = new FormData()
  if (work.kind === 'claim' || work.kind === 'applied') {
    data.set('applicationId', work.applicationId)
  }
  if (work.kind === 'applied') data.set('stage', 'APPLIED')
  if (work.kind === 'take') data.set('id', work.goalId)
  return data
}

/** Sends the message as this colleague, and does what belongs to it. */
export async function sendPrepared(input: {
  stepId: string
  text: string
  translation?: string
}): Promise<PreparedAnswer> {
  const staff = await getCurrentUser()
  if (!staff) return { ok: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }
  const parsed = messageSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: ERROR_MESSAGES.INVALID_INPUT }
  const { text, translation } = parsed.data
  const body = translation ? `${text}\n\n— — —\n\n${translation}` : text
  if (body.length > MESSAGE_BODY_MAX_LENGTH) {
    return { ok: false, error: 'Der Text ist zu lang. Bitte kürzen Sie ihn.' }
  }

  const work = await prepareStep(staff, parsed.data.stepId)
  if (!work?.thread || work.prepared.kind !== 'message') return NOT_THERE_ANY_MORE
  const { thread, effect } = work
  try {
    // Claiming first: if a colleague was faster, nobody writes twice.
    if (effect.kind === 'claim') await claimApplication(form(effect))
    if (effect.kind === 'take') {
      const taken = await takeGoal(form(effect))
      if (!taken.success) return { ok: false, error: taken.error ?? ERROR_MESSAGES.SAVE_ERROR }
    }
    const { id: threadId } = await getOrCreateThread(thread.residentId, thread.desk)
    const sent = await appendMessage({
      threadId,
      party: { kind: 'staff', userId: staff.id },
      body,
    })
    await logAudit({
      action: 'CREATE',
      entity: 'MESSAGE',
      entityId: sent.id,
      changes: { residentId: thread.residentId, desk: thread.desk, by: staff.name },
    })
    if (effect.kind === 'asked') await askAgainLater(staff.id, parsed.data.stepId)
  } catch (error) {
    logger.errorWithCause('Sending a prepared message failed', error)
    return { ok: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }
  revalidatePath('/', 'layout')
  return { ok: true, message: `Gesendet an ${work.prepared.to}.` }
}

/** «Ist verschickt»: the colleague's own mail program has sent it. */
export async function markPreparedSent(id: string): Promise<PreparedAnswer> {
  const staff = await getCurrentUser()
  if (!staff) return { ok: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }
  const parsed = stepId.safeParse(id)
  const work = parsed.success ? await prepareStep(staff, parsed.data) : null
  if (!work || work.prepared.kind !== 'mail') return NOT_THERE_ANY_MORE
  if (work.effect.kind === 'applied') {
    const moved = await changeApplicationStage({}, form(work.effect))
    if (moved.error) return { ok: false, error: moved.error }
  } else {
    await askAgainLater(staff.id, work.prepared.stepId)
  }
  revalidatePath('/', 'layout')
  return {
    ok: true,
    message: 'Eingetragen. Kommt keine Antwort, erinnert Sie das Portal ans Nachfragen.',
  }
}

/** AI on request, for one draft. Nothing is saved and nothing is sent. */
export async function rewritePrepared(input: {
  stepId: string
  wish: string
  text: string
}): Promise<{ ok: true; text: string; translation: string | null } | { ok: false; error: string }> {
  const staff = await getCurrentUser()
  if (!staff) return { ok: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }
  const parsed = z
    .object({ stepId, wish: z.enum(DRAFT_WISHES), text: z.string().max(MESSAGE_BODY_MAX_LENGTH) })
    .safeParse(input)
  if (!parsed.success) return { ok: false, error: ERROR_MESSAGES.INVALID_INPUT }
  const work = await prepareStep(staff, parsed.data.stepId)
  if (!work || work.prepared.kind === 'places') {
    return NOT_THERE_ANY_MORE
  }
  const { prepared } = work
  if (!prepared.ai) return { ok: false, error: AI_FORM_ERRORS.forbidden }
  const rate = consumeRateLimit(`ai-draft:${staff.id}`)
  if (!rate.allowed) return { ok: false, error: AI_FORM_ERRORS.rateLimited(rate.retryAfter) }
  try {
    const written = await rewriteDraft({
      wish: parsed.data.wish,
      draft: parsed.data.text,
      asked: prepared.kind === 'message' ? prepared.asked : [],
      names: {
        TEAM: staff.name,
        ...(prepared.kind === 'message'
          ? { PERSON: prepared.to }
          : { KONTAKT: prepared.toName, PERSON: prepared.about }),
      },
      language:
        prepared.kind === 'message' && prepared.translation
          ? LOCALES[prepared.translation.locale].endonym
          : null,
    })
    return { ok: true, ...written }
  } catch (error) {
    logger.errorWithCause('Rewriting a draft failed', error)
    return { ok: false, error: 'Die KI antwortet gerade nicht. Ihr Text ist unverändert.' }
  }
}
