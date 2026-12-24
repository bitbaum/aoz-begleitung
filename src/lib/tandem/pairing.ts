/**
 * Tandem pairing suggestions — explainable, never a decision (B15).
 *
 * Same spirit as the housing compatibility: every suggestion carries the
 * reasons it was made AND what does not match, so the coordinator decides
 * with the evidence in front of them. Nothing is proposed automatically.
 *
 * Inputs are ONLY what the client wrote on their tandem request and what the
 * volunteer wrote on their registration. A client's own facts (insurance,
 * health contacts, permit) are never an input — the guard test in
 * client-facts/__tests__/never-an-input-to-a-decision.test.ts covers this
 * directory.
 *
 * Two hard conditions, because without them there is no tandem to start: a
 * language in common, and something the client wants that the volunteer
 * offers. Everything else ranks.
 */

export interface PairingRequest {
  id: string
  residentId: string
  wants: readonly string[]
  languages: readonly string[]
  availability: readonly string[]
  area: string | null
}

export interface PairingVolunteer {
  id: string
  firstName: string
  status: string
  offers: readonly string[]
  languages: readonly string[]
  availability: readonly string[]
  area: string | null
  /** Tandems they are already in; somebody free comes first. */
  runningTandems?: number
}

export type PairingReason =
  | { kind: 'LANGUAGE'; values: string[] }
  | { kind: 'OFFER'; values: string[] }
  | { kind: 'TIME'; values: string[] }
  | { kind: 'AREA'; values: string[] }

export type PairingGap = 'NO_COMMON_TIME' | 'DIFFERENT_AREA' | 'AREA_UNKNOWN' | 'HAS_TANDEM'

export interface PairingSuggestion {
  volunteerId: string
  firstName: string
  score: number
  reasons: PairingReason[]
  gaps: PairingGap[]
}

/** Weights are stated, not tuned in secret. Shown on the algorithm page if needed. */
export const PAIRING_WEIGHTS = { language: 3, offer: 4, time: 2, area: 1 } as const

function common(a: readonly string[], b: readonly string[]): string[] {
  const set = new Set(b)
  return Array.from(new Set(a.filter((value) => set.has(value))))
}

function normaliseArea(area: string | null): string | null {
  const trimmed = area?.trim().toLowerCase()
  return trimmed ? trimmed.replace(/\s+/g, ' ') : null
}

/** One volunteer against one request. `null` when a hard condition fails. */
export function explainPairing(
  request: PairingRequest,
  volunteer: PairingVolunteer,
): PairingSuggestion | null {
  if (volunteer.status !== 'ACTIVE') return null
  const languages = common(request.languages, volunteer.languages)
  const offers = common(request.wants, volunteer.offers)
  if (languages.length === 0 || offers.length === 0) return null

  const reasons: PairingReason[] = [
    { kind: 'LANGUAGE', values: languages },
    { kind: 'OFFER', values: offers },
  ]
  const gaps: PairingGap[] = []
  let score = languages.length * PAIRING_WEIGHTS.language + offers.length * PAIRING_WEIGHTS.offer

  const times = common(request.availability, volunteer.availability)
  if (times.length > 0) {
    reasons.push({ kind: 'TIME', values: times })
    score += times.length * PAIRING_WEIGHTS.time
  } else {
    gaps.push('NO_COMMON_TIME')
  }

  const a = normaliseArea(request.area)
  const b = normaliseArea(volunteer.area)
  if (!a || !b) {
    gaps.push('AREA_UNKNOWN')
  } else if (a === b) {
    reasons.push({ kind: 'AREA', values: [request.area!.trim()] })
    score += PAIRING_WEIGHTS.area
  } else {
    gaps.push('DIFFERENT_AREA')
  }

  if ((volunteer.runningTandems ?? 0) > 0) gaps.push('HAS_TANDEM')

  return { volunteerId: volunteer.id, firstName: volunteer.firstName, score, reasons, gaps }
}

/**
 * Ranked suggestions for one request: the free volunteers first, then by fit.
 * `triedVolunteerIds` were already proposed for this request, whatever came of
 * it: somebody who said no is not asked again.
 */
export function suggestPairings(
  request: PairingRequest,
  volunteers: readonly PairingVolunteer[],
  triedVolunteerIds: ReadonlySet<string> = new Set(),
  limit = 5,
): PairingSuggestion[] {
  return volunteers
    .filter((volunteer) => !triedVolunteerIds.has(volunteer.id))
    .map((volunteer) => explainPairing(request, volunteer))
    .filter((s): s is PairingSuggestion => s !== null)
    .sort(
      (x, y) =>
        Number(x.gaps.includes('HAS_TANDEM')) - Number(y.gaps.includes('HAS_TANDEM')) ||
        y.score - x.score ||
        x.firstName.localeCompare(y.firstName),
    )
    .slice(0, limit)
}

/** What a proposed pair has in common, for the two people themselves. Never the area. */
export function commonGround(
  request: Pick<PairingRequest, 'wants' | 'languages' | 'availability'>,
  volunteer: Pick<PairingVolunteer, 'offers' | 'languages' | 'availability'>,
) {
  return {
    offers: common(request.wants, volunteer.offers),
    languages: common(request.languages, volunteer.languages),
    slots: common(request.availability, volunteer.availability),
  }
}
