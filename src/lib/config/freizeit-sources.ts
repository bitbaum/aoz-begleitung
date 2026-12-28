import type { MessageKey } from '@/lib/i18n'
import { REGION } from './regions'

/**
 * Where free time is listed around here. ONE list, read by the portal's «Mehr
 * entdecken» cards and the staff page `/activities/sources`. The list belongs
 * to the region (`regions/`). Staff, or residents via «Aktivität vorschlagen»,
 * paste a link and the user-invoked AI fill drafts the activity.
 */
export const FREIZEIT_SOURCES = REGION.freeTime

/** Cheaper culture, sport and courses with a low income. */
export const DISCOUNT_CARD = REGION.discountCard

export function freizeitSourceKey(id: string): MessageKey {
  return `freizeit.source.${id}` as MessageKey
}
