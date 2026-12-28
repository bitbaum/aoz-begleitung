import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { TASK_MIX_TASK_LABELS } from '@/lib/config/task-mix'
import { rankPlaces, type Fit, type PlaceFacts, type Wishes } from '@/lib/match/jobs'

/** Places that fit what somebody said they want, in the coach's words. */
export interface OpenPlace extends PlaceFacts {
  id: string
  organisation: string
}

export interface PlaceSuggestion {
  id: string
  title: string
  organisation: string
  /** Why it fits, in a few words each. */
  reasons: string[]
  /** What to talk about first. */
  gap: string | null
}

export const SUGGESTED_PLACES = 3

/** Why a place and a person fit, and what to talk about first. */
export function fitInWords(fit: Fit): Pick<PlaceSuggestion, 'reasons' | 'gap'> {
  const wanted = [...(fit.role ? [fit.role] : []), ...fit.tasks.map((t) => TASK_MIX_TASK_LABELS[t])]
  return {
    reasons: [
      `Gewünscht: ${wanted.join('; ')}`,
      ...(fit.germanEnough ? [`Deutsch ${fit.germanEnough} genügt`] : []),
      ...(fit.hoursFit ? [`${fit.hoursFit} Stunden pro Woche passen`] : []),
    ],
    gap: fit.germanMissing
      ? `Verlangt Deutsch ${fit.germanMissing.needs}, im Profil steht ${fit.germanMissing.has}`
      : null,
  }
}

export function suggestPlaces(
  places: readonly OpenPlace[],
  wishes: Wishes,
  limit = SUGGESTED_PLACES,
): PlaceSuggestion[] {
  const byTitle = [...places].sort((a, b) => a.title.localeCompare(b.title, STAFF_LANGUAGE))
  return rankPlaces(byTitle, wishes)
    .slice(0, limit)
    .map(({ place: { id, title, organisation }, fit }) => ({
      id,
      title,
      organisation,
      ...fitInWords(fit),
    }))
}
