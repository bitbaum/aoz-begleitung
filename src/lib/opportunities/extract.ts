/**
 * Draft a listing from what a client brought — the AI call, server-side.
 *
 * Uses the SAME form definition the staff assistant uses (`OPPORTUNITY_FORM`),
 * so the model may write exactly the fields a coach's assistant may, and never
 * the two it must not (`permitRequirement`, `status`). Disclosed on
 * /ki-datenschutz (`AI_SURFACES`) and to the client on the form itself.
 *
 * BEST EFFORT. No provider, a refusal or nonsense: the find is still saved as
 * a draft with the client's own words, and the coach fills it in. A client's
 * report must never be lost to a model being down.
 *
 * A photo is NOT sent to a model: the disclosed providers are text-only in
 * this product, and the picture may show more than the notice. The coach
 * reads the photo; it is deleted when the listing is published or archived.
 */

import { MIN_INSTRUCTION_LENGTH, runFormAssist } from '@fleet/ai-forms'
import { completeText, hasAIProvider } from '@/lib/ai/provider'
import { OPPORTUNITY_FORM } from '@/lib/config/ai-forms'
import { AI_FORM_MESSAGES } from '@/lib/constants/labels/ai-forms'
import { logger } from '@/lib/logger'

export async function extractListingValues(
  instruction: string,
): Promise<{ values: Record<string, unknown>; aiDrafted: boolean }> {
  if (!hasAIProvider() || instruction.trim().length < MIN_INSTRUCTION_LENGTH.fill) {
    return { values: {}, aiDrafted: false }
  }
  try {
    const result = await runFormAssist({
      target: OPPORTUNITY_FORM,
      request: { intent: 'fill', instruction },
      complete: completeText,
      messages: AI_FORM_MESSAGES,
    })
    if (!result.ok) return { values: {}, aiDrafted: false }
    return { values: result.values, aiDrafted: result.changed.length > 0 }
  } catch (error) {
    logger.errorWithCause('Failed to draft a found listing', error)
    return { values: {}, aiDrafted: false }
  }
}
