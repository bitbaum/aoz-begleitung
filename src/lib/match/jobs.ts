import { CEFR_LEVELS } from '@/lib/config/learning'
import { readTaskShare, type TaskMix, type TaskMixTaskId } from '@/lib/config/task-mix'

/**
 * Does a place meet what a person said they want? The ONE rule behind every
 * surface that brings the two together: the coach's suggestions for a person,
 * the people a place could be proposed to, the client's own board, and the
 * notice when a new place goes up.
 *
 * It compares stated facts only: wanted work, German, hours. What nobody stated
 * is never held against a place or a person, and a gap is said, not hidden.
 * Permits, health and background are not read here. It does not measure
 * people: `rankPlaces` sorts places for one person; people are never ranked.
 */
export interface Wishes {
  goalTasks: readonly TaskMixTaskId[]
  /** Jobs they look for, in their own words. */
  goalRoles: readonly string[]
  /** The level in the profile, or null when unknown. */
  german: string | null
  hoursPerWeek: number | null
}

export interface PlaceFacts {
  title: string
  taskMix: unknown
  germanLevel: string | null
  hoursPerWeek: number | null
}

export interface Fit {
  /** The wanted work this place consists of. */
  tasks: TaskMixTaskId[]
  /** One of them is the main thing there. */
  main: boolean
  /** The wanted job its title names. */
  role: string | null
  /** The level the place asks for, when the profile reaches it. */
  germanEnough: string | null
  /** The level asked for and the one stated, when it does not. */
  germanMissing: { needs: string; has: string } | null
  /** Hours per week, when they are within what the person wants. */
  hoursFit: number | null
}

const SCALE: readonly string[] = [...CEFR_LEVELS, 'NATIVE']
/** Shorter words ("IT", "Bar") would be found inside others. */
export const ROLE_MIN_LENGTH = 4

/** Null when the place meets no wish that was stated. */
export function fitOf(place: PlaceFacts, wishes: Wishes): Fit | null {
  const mix = (place.taskMix ?? {}) as TaskMix
  const tasks = wishes.goalTasks.filter((task) =>
    ['MAIN', 'ALSO'].includes(readTaskShare(mix[task]) ?? ''),
  )
  const title = place.title.toLowerCase()
  const role =
    wishes.goalRoles.find(
      (wanted) =>
        wanted.trim().length >= ROLE_MIN_LENGTH && title.includes(wanted.trim().toLowerCase()),
    ) ?? null
  if (tasks.length === 0 && !role) return null

  const has = wishes.german ? SCALE.indexOf(wishes.german) : -1
  const needs = place.germanLevel ? SCALE.indexOf(place.germanLevel) : -1
  const known = has >= 0 && needs >= 0
  return {
    tasks,
    main: tasks.some((task) => readTaskShare(mix[task]) === 'MAIN'),
    role,
    germanEnough: known && has >= needs ? place.germanLevel : null,
    germanMissing:
      known && has < needs ? { needs: place.germanLevel!, has: wishes.german! } : null,
    hoursFit:
      wishes.hoursPerWeek !== null &&
      place.hoursPerWeek !== null &&
      place.hoursPerWeek <= wishes.hoursPerWeek
        ? place.hoursPerWeek
        : null,
  }
}

const weight = (fit: Fit) =>
  (fit.role ? 3 : 0) +
  (fit.main ? 2 : 0) +
  (fit.tasks.length > 0 ? 1 : 0) +
  (fit.germanEnough ? 1 : 0) +
  (fit.hoursFit ? 1 : 0) -
  (fit.germanMissing ? 2 : 0)

/** The places that meet somebody's wishes, best first. Equal ones keep their order. */
export function rankPlaces<P extends PlaceFacts>(
  places: readonly P[],
  wishes: Wishes,
): { place: P; fit: Fit }[] {
  return places
    .flatMap((place) => {
      const fit = fitOf(place, wishes)
      return fit ? [{ place, fit }] : []
    })
    .sort((a, b) => weight(b.fit) - weight(a.fit))
}

/** What the rule reads of a career profile. */
export function wishesOf(profile: {
  goalTasks: readonly TaskMixTaskId[]
  goalRoles: readonly string[]
  languages: readonly { code: string; level: string }[]
  hoursPerWeek: number | null
}): Wishes {
  return {
    goalTasks: profile.goalTasks,
    goalRoles: profile.goalRoles,
    german: profile.languages.find((row) => row.code === 'de')?.level ?? null,
    hoursPerWeek: profile.hoursPerWeek,
  }
}
