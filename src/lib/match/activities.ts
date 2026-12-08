/**
 * The agenda adapter for the match engine: which activities and house events
 * to suggest to one client, and why. Pure — the caller loads the rows.
 *
 * Inputs are only what the client said about themselves (`interests`, the
 * languages on their profile) and what the offer says about itself. Nothing
 * client-kept (insurance, permit, contacts) and nothing about origin or
 * religion is ever a factor.
 */
import type { MatchFactor } from './engine'

export interface AgendaMatchSubject {
  /** ActivityCategory values the client ticked. Empty = not said. */
  interests: readonly string[]
  /** Language codes or names on the profile, lowercased by the adapter. */
  languages: readonly string[]
}

export interface AgendaMatchCandidate {
  id: string
  kind: 'activity' | 'houseEvent'
  category: string | null
  /** FREE | UNDER_10 | DISCOUNT_CARD | PAID; null for house events. */
  cost: string | null
  /** ISO 639-1 codes the offer is held in. Empty = not stated. */
  languages: readonly string[]
  startsAt: Date | null
  /** A member of the client's team recommended it (ActivityRecommendation). */
  recommended?: boolean
}

export const MATCH_REASON_KEYS = {
  interest: 'match.reason.interest',
  language: 'match.reason.language',
  free: 'match.reason.free',
  discount: 'match.reason.discount',
  soon: 'match.reason.soon',
  house: 'match.reason.house',
  recommended: 'match.reason.recommended',
} as const

const DAY_MS = 24 * 60 * 60 * 1000

/** Lowercase two/three-letter codes out of whatever the profile holds. */
function languageCodes(values: readonly string[]): Set<string> {
  const names: Record<string, string> = {
    deutsch: 'de',
    german: 'de',
    englisch: 'en',
    english: 'en',
    französisch: 'fr',
    french: 'fr',
    arabisch: 'ar',
    arabic: 'ar',
    tigrinya: 'ti',
    tigrinisch: 'ti',
    persisch: 'fa',
    farsi: 'fa',
    dari: 'fa',
    somali: 'so',
    albanisch: 'sq',
    albanian: 'sq',
    türkisch: 'tr',
    turkish: 'tr',
    ukrainisch: 'uk',
    ukrainian: 'uk',
    russisch: 'ru',
    russian: 'ru',
  }
  const out = new Set<string>()
  for (const raw of values) {
    const value = raw.trim().toLowerCase()
    if (/^[a-z]{2,3}$/.test(value)) out.add(value)
    else if (names[value]) out.add(names[value])
  }
  return out
}

export function agendaFactors(now: Date): MatchFactor<AgendaMatchSubject, AgendaMatchCandidate>[] {
  return [
    {
      id: 'interest',
      weight: 3,
      judge(subject, candidate) {
        if (subject.interests.length === 0 || !candidate.category) return { known: false }
        return subject.interests.includes(candidate.category)
          ? { known: true, value: 1, reason: MATCH_REASON_KEYS.interest }
          : { known: true, value: 0.2 }
      },
    },
    {
      id: 'language',
      weight: 2,
      judge(subject, candidate) {
        const mine = languageCodes(subject.languages)
        if (mine.size === 0 || candidate.languages.length === 0) return { known: false }
        return candidate.languages.some((code) => mine.has(code.toLowerCase()))
          ? { known: true, value: 1, reason: MATCH_REASON_KEYS.language }
          : { known: true, value: 0.3 }
      },
    },
    {
      id: 'cost',
      weight: 1,
      judge(_subject, candidate) {
        if (candidate.kind === 'houseEvent') return { known: false }
        switch (candidate.cost) {
          case 'FREE':
          case 'UNDER_10':
            return { known: true, value: 1, reason: MATCH_REASON_KEYS.free }
          case 'DISCOUNT_CARD':
            return { known: true, value: 0.8, reason: MATCH_REASON_KEYS.discount }
          case 'PAID':
            return { known: true, value: 0.3 }
          default:
            return { known: false }
        }
      },
    },
    {
      id: 'soon',
      weight: 1,
      judge(_subject, candidate) {
        if (!candidate.startsAt) return { known: false }
        const days = (candidate.startsAt.getTime() - now.getTime()) / DAY_MS
        if (days < 0) return { known: false }
        if (days <= 7) return { known: true, value: 1, reason: MATCH_REASON_KEYS.soon }
        return { known: true, value: days <= 21 ? 0.6 : 0.4 }
      },
    },
    {
      id: 'recommended',
      weight: 3,
      judge(_subject, candidate) {
        return candidate.recommended
          ? { known: true, value: 1, reason: MATCH_REASON_KEYS.recommended }
          : { known: false }
      },
    },
    {
      id: 'house',
      weight: 2,
      judge(_subject, candidate) {
        return candidate.kind === 'houseEvent'
          ? { known: true, value: 1, reason: MATCH_REASON_KEYS.house }
          : { known: false }
      },
    },
  ]
}
