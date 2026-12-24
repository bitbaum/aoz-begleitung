import { COMMUNITY_LANGUAGE_ENDONYMS, isCommunityLanguage } from '@/lib/config/directory'
import {
  TANDEM_OFFER_LABELS,
  TANDEM_SLOT_LABELS,
  type TandemOfferId,
  type TandemSlotId,
} from '@/lib/config/tandem'

/** Stored ids as the German words the volunteer area shows. */
export const offerNames = (ids: readonly string[]) =>
  ids.map((id) => TANDEM_OFFER_LABELS[id as TandemOfferId] ?? id).join(', ')

export const slotNames = (ids: readonly string[]) =>
  ids.map((id) => TANDEM_SLOT_LABELS[id as TandemSlotId] ?? id).join(', ')

export const languageNames = (codes: readonly string[]) =>
  codes.map((c) => (isCommunityLanguage(c) ? COMMUNITY_LANGUAGE_ENDONYMS[c] : c)).join(', ')
