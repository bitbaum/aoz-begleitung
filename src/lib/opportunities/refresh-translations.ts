import { eq } from 'drizzle-orm'
import { db, opportunity } from '@/lib/db'
import type { LocaleId } from '@/lib/i18n'
import { logger } from '@/lib/logger'
import { portalLocaleIds, translateListing } from './translate'
import { localesNeedingTranslation, type ListingTranslations } from './translation'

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
export async function refreshTranslations(opportunityId: string): Promise<void> {
  try {
    const listing = await db.query.opportunity.findFirst({
      where: eq(opportunity.id, opportunityId),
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
      .update(opportunity)
      .set({ translations })
      .where(eq(opportunity.id, opportunityId))
  } catch (error) {
    logger.errorWithCause('Failed to refresh listing translations', error, { opportunityId })
  }
}
