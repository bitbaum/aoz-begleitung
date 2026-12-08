import { NextRequest, NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { emptyValues, runFormAssist } from '@fleet/ai-forms'
import { db, residentDocument } from '@/lib/db'
import { getPortalResident } from '@/lib/portal-auth'
import { consumeRateLimit } from '@/lib/auth/rate-limit'
import { completeText, hasAIProvider } from '@/lib/ai/provider'
import {
  ASSIST_FAILURE_CODES,
  CV_ASSIST_FORM,
  assistFailureCode,
  prepareAssistText,
  proposalFromValues,
  proposalIsEmpty,
} from '@/lib/career/assist'
import { extractCvText } from '@/lib/career/cv-text'
import { logger } from '@/lib/logger'

/**
 * POST /api/portal/profile/career/extract
 *
 * Body: `{ text }` (pasted CV text) or `{ documentId }` (one of the client's
 * own CV files). Returns a PROPOSAL of profile entries — it saves nothing.
 * The portal shows each entry with a tick box, and only the client's own
 * Save writes the profile.
 *
 * AI, and disclosed as such (`config/ai-disclosure.ts`, `/ki-datenschutz`):
 * the CV text, with e-mail addresses and phone numbers removed first, goes
 * to the disclosed provider. Called only when the client presses the button —
 * never in the background. Rate-limited per client.
 *
 * Errors are codes the portal translates (`profile.career.ai.error.*`).
 */

function fail(code: string, status: number) {
  return NextResponse.json({ success: false, code }, { status })
}

export async function POST(request: NextRequest) {
  const resident = await getPortalResident()
  if (!resident) return fail('signedOut', 401)
  if (!hasAIProvider()) return fail('unavailable', 503)

  const body = (await request.json().catch(() => null)) as {
    text?: unknown
    documentId?: unknown
  } | null

  let source = typeof body?.text === 'string' ? body.text : ''

  if (!source && typeof body?.documentId === 'string') {
    // Only the client's own file — matched on both ids.
    const document = await db.query.residentDocument.findFirst({
      where: and(
        eq(residentDocument.id, body.documentId),
        eq(residentDocument.residentId, resident.id),
      ),
      columns: { mimeType: true },
      with: { blob: { columns: { data: true } } },
    })
    if (!document?.blob) return fail('notFound', 404)
    const extracted = await extractCvText(new Uint8Array(document.blob.data), document.mimeType)
    if (!extracted.ok) return fail(extracted.code, 422)
    source = extracted.text
  }

  const text = prepareAssistText(source)
  if (text.length < 40) return fail('tooShort', 400)

  const rate = consumeRateLimit(`career-assist:${resident.id}`)
  if (!rate.allowed) return fail('rateLimited', 429)

  try {
    const result = await runFormAssist({
      target: CV_ASSIST_FORM,
      request: { intent: 'fill', instruction: text, values: emptyValues(CV_ASSIST_FORM.fields) },
      complete: completeText,
      messages: ASSIST_FAILURE_CODES,
    })
    if (!result.ok) return fail(assistFailureCode(result.error), 422)

    const proposal = proposalFromValues(result.values)
    if (proposalIsEmpty(proposal)) return fail('nothingFound', 422)
    return NextResponse.json({ success: true, data: proposal })
  } catch (error) {
    logger.errorWithCause('Career CV assist failed', error)
    return fail('unavailable', 502)
  }
}
