/**
 * Form assist for a partner organisation, through its link (no account).
 *
 * POST /api/partner/<token>/form-assist
 *
 * The same handler and the same form definition as the staff route, so the
 * model may write exactly the fields a coach's assistant may — and never the
 * work-permit route or the publishing status (`OPPORTUNITY_AI_EXCLUDED`). Only
 * the opportunity form is offered here, and only while the link is live.
 * Disclosed on /ki-datenschutz (`AI_SURFACES`).
 */

import { createFormAssistHandler, type AuthorizeResult } from '@fleet/ai-forms/server'
import { consumeRateLimit } from '@/lib/auth/rate-limit'
import { completeText, hasAIProvider } from '@/lib/ai/provider'
import { OPPORTUNITY_FORM } from '@/lib/config/ai-forms'
import { AI_FORM_ERRORS, AI_FORM_MESSAGES } from '@/lib/constants'
import { resolvePartnerLink } from '@/lib/opportunities/partner-links'

type Context = { params: Promise<{ token: string }> }

export async function POST(request: Request, context: Context): Promise<Response> {
  const { token } = await context.params

  async function authorize(): Promise<AuthorizeResult> {
    if (!hasAIProvider()) return { ok: false, status: 503, error: AI_FORM_ERRORS.notConfigured }
    const link = await resolvePartnerLink(token)
    if (!link) return { ok: false, status: 401, error: AI_FORM_ERRORS.unauthenticated }
    const rate = consumeRateLimit(`partner-ai:${link.id}`)
    if (!rate.allowed) {
      return { ok: false, status: 429, error: AI_FORM_ERRORS.rateLimited(rate.retryAfter) }
    }
    return { ok: true }
  }

  const handler = createFormAssistHandler({
    targets: [OPPORTUNITY_FORM],
    complete: completeText,
    authorize,
    messages: AI_FORM_MESSAGES,
  })
  return handler(request)
}
