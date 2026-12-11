import { rankCandidates, type MatchResult } from '@/lib/match/engine'
import {
  agendaFactors,
  type AgendaMatchCandidate,
  type AgendaMatchSubject,
} from '@/lib/match/activities'

/** What the agenda and the weekly mail need about an activity. */
export interface SuggestableActivity {
  id: string
  title: string
  category: string
  cost: string
  languages: readonly string[] | null
  startsAt: Date | null
  /** Recommended to this client by their team. */
  recommended?: boolean
}

/** What they need about a house event. */
export interface SuggestableHouseEvent {
  id: string
  title: string
  startsAt: Date
  status?: string
}

export interface Suggestion {
  id: string
  kind: 'activity' | 'houseEvent'
  title: string
  startsAt: Date | null
  reasons: string[]
}

/**
 * «Für Sie passend, weil …»: the best offers for one client, each with the
 * reasons the engine found. House events that were cancelled are never
 * suggested. Pure — the page and the weekly mail load the rows.
 */
export function suggestForClient(
  subject: AgendaMatchSubject,
  activities: readonly SuggestableActivity[],
  houseEvents: readonly SuggestableHouseEvent[],
  now: Date,
  limit: number,
): Suggestion[] {
  const titles = new Map<string, string>()
  const candidates: AgendaMatchCandidate[] = []
  for (const event of houseEvents) {
    if (event.status === 'CANCELLED' || event.startsAt < now) continue
    const id = `houseEvent:${event.id}`
    titles.set(id, event.title)
    candidates.push({
      id,
      kind: 'houseEvent',
      category: null,
      cost: null,
      languages: [],
      startsAt: event.startsAt,
    })
  }
  for (const activity of activities) {
    const id = `activity:${activity.id}`
    titles.set(id, activity.title)
    candidates.push({
      id,
      kind: 'activity',
      category: activity.category,
      cost: activity.cost,
      languages: activity.languages ?? [],
      startsAt: activity.startsAt,
      recommended: activity.recommended === true,
    })
  }
  return rankCandidates(subject, candidates, agendaFactors(now), limit).map(
    (result: MatchResult<AgendaMatchCandidate>) => ({
      id: result.candidate.id.slice(result.candidate.id.indexOf(':') + 1),
      kind: result.candidate.kind,
      title: titles.get(result.candidate.id) ?? '',
      startsAt: result.candidate.startsAt,
      reasons: result.reasons,
    }),
  )
}
