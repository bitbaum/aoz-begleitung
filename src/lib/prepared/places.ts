import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { CEFR_LEVELS } from '@/lib/config/learning'
import {
  readTaskShare,
  TASK_MIX_TASK_LABELS,
  type TaskMix,
  type TaskMixTaskId,
} from '@/lib/config/task-mix'

/**
 * Places that fit what somebody said they want, each with its reasons.
 *
 * It sorts PLACES for one person, never people for a place, and it compares
 * stated facts only: their goals, their German, their hours. What nobody
 * stated is not held against a place, and a gap is said, not hidden: whether
 * B1 is really needed is for the coach and the person to talk about.
 */
export interface Wishes {
  goalTasks: readonly TaskMixTaskId[]
  /** The level in the profile, or null when unknown. */
  german: string | null
  hoursPerWeek: number | null
}

export interface OpenPlace {
  id: string
  title: string
  organisation: string
  taskMix: unknown
  germanLevel: string | null
  hoursPerWeek: number | null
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

const SCALE: readonly string[] = [...CEFR_LEVELS, 'NATIVE']

export function suggestPlaces(places: readonly OpenPlace[], wishes: Wishes): PlaceSuggestion[] {
  return places
    .flatMap((place) => {
      const mix = (place.taskMix ?? {}) as TaskMix
      const wanted = wishes.goalTasks.filter((task) =>
        ['MAIN', 'ALSO'].includes(readTaskShare(mix[task]) ?? ''),
      )
      // Without a stated wish that this place meets there is nothing to suggest.
      if (wanted.length === 0) return []

      const has = wishes.german ? SCALE.indexOf(wishes.german) : -1
      const needs = place.germanLevel ? SCALE.indexOf(place.germanLevel) : -1
      const knownGerman = has >= 0 && needs >= 0
      const fitsHours =
        wishes.hoursPerWeek !== null &&
        place.hoursPerWeek !== null &&
        place.hoursPerWeek <= wishes.hoursPerWeek

      const reasons = [
        `Gewünscht: ${wanted.map((task) => TASK_MIX_TASK_LABELS[task]).join('; ')}`,
        ...(knownGerman && has >= needs ? [`Deutsch ${place.germanLevel} genügt`] : []),
        ...(fitsHours ? [`${place.hoursPerWeek} Stunden pro Woche passen`] : []),
      ]
      const gap =
        knownGerman && has < needs
          ? `Verlangt Deutsch ${place.germanLevel}, im Profil steht ${wishes.german}`
          : null
      const main = wanted.some((task) => readTaskShare(mix[task]) === 'MAIN')
      const score = (main ? 2 : 0) + reasons.length - (gap ? 2 : 0)
      const { id, title, organisation } = place
      return [{ score, suggestion: { id, title, organisation, reasons, gap } }]
    })
    .sort(
      (a, b) =>
        b.score - a.score || a.suggestion.title.localeCompare(b.suggestion.title, STAFF_LANGUAGE),
    )
    .slice(0, SUGGESTED_PLACES)
    .map(({ suggestion }) => suggestion)
}
