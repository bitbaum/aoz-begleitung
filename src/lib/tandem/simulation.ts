/**
 * Simulated tandem data — PURE row builders, tested; the script that writes
 * them is scripts/db/simulation/community.ts.
 *
 * Only the tandem side is simulated: invented volunteers (names nobody has,
 * addresses on the reserved `.invalid` domain), requests from SIMULATED
 * residents, and tandems in every state. Directory entries and activities are
 * deliberately NOT simulated — a client could call an invented dentist.
 */

import { TANDEM_AVAILABILITY, TANDEM_OFFERS } from '@/lib/config/tandem'
import { agree, endTandem, type TandemState } from './lifecycle'
import { explainPairing } from './pairing'

export type Rng = () => number

/** Mulberry32 — small, seedable, so a simulation is reproducible. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

function some<T>(rng: Rng, items: readonly T[], min = 1, max = 2): T[] {
  const count = min + Math.floor(rng() * (max - min + 1))
  const pool = [...items]
  const out: T[] = []
  while (out.length < count && pool.length)
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0])
  return out
}

/** Obviously invented — the `Sim` prefix keeps them from passing for a real person. */
const FIRST = ['Simona', 'Simon', 'Silja', 'Sina', 'Sami', 'Sira', 'Silvan', 'Simea']
const LAST = ['Testmann', 'Probst-Sim', 'Beispiel', 'Musterli']
const AREAS = ['Altstetten', 'Oerlikon', 'Wiedikon', 'Schwamendingen', null] as const
const LANG_POOL = ['de', 'en', 'fr', 'ar', 'ti', 'fa', 'uk', 'tr'] as const

export const SIMULATED_EMAIL_DOMAIN = 'sim.invalid'

export interface SimVolunteer {
  id: string
  firstName: string
  lastName: string
  email: string
  languages: string[]
  offers: string[]
  availability: string[]
  area: string | null
  codeOfConductAcceptedAt: Date
  status: 'APPLIED' | 'VETTED' | 'ACTIVE' | 'PAUSED' | 'DECLINED'
  checksDone: string[]
}

const STATUS_MIX: SimVolunteer['status'][] = [
  'ACTIVE',
  'ACTIVE',
  'ACTIVE',
  'APPLIED',
  'VETTED',
  'PAUSED',
  'DECLINED',
]

export function buildSimulatedVolunteers(
  count: number,
  rng: Rng,
  newId: () => string,
  now: Date,
): SimVolunteer[] {
  return Array.from({ length: count }, (_, i) => {
    const status = STATUS_MIX[i % STATUS_MIX.length]
    const vetted = status !== 'APPLIED' && status !== 'DECLINED'
    return {
      id: newId(),
      firstName: pick(rng, FIRST),
      lastName: pick(rng, LAST),
      email: `freiwillig-${i + 1}@${SIMULATED_EMAIL_DOMAIN}`,
      // Every simulated volunteer speaks German, so pairs actually form.
      languages: Array.from(new Set(['de', ...some(rng, LANG_POOL, 0, 2)])),
      offers: some(rng, TANDEM_OFFERS, 1, 3),
      availability: some(rng, TANDEM_AVAILABILITY, 1, 2),
      area: pick(rng, AREAS),
      codeOfConductAcceptedAt: now,
      status,
      checksDone: vetted ? ['INTRO_TALK', 'CODE_OF_CONDUCT'] : [],
    }
  })
}

export interface SimRequest {
  id: string
  residentId: string
  shownName: string
  wants: string[]
  languages: string[]
  availability: string[]
  area: string | null
  note: null
  status: 'OPEN' | 'PAIRED' | 'WITHDRAWN'
}

/** Roughly one resident in three asks; never more than one request each. */
export function buildSimulatedRequests(
  residents: readonly { id: string }[],
  rng: Rng,
  newId: () => string,
): SimRequest[] {
  return residents
    .filter(() => rng() < 0.34)
    .map((resident) => ({
      id: newId(),
      residentId: resident.id,
      shownName: pick(rng, FIRST),
      wants: some(rng, TANDEM_OFFERS, 1, 2),
      languages: Array.from(new Set(['de', ...some(rng, LANG_POOL, 0, 1)])),
      availability: some(rng, TANDEM_AVAILABILITY, 1, 2),
      area: pick(rng, AREAS),
      note: null,
      status: 'OPEN' as const,
    }))
}

export interface SimTandem extends TandemState {
  id: string
  requestId: string
  residentId: string
  volunteerId: string
  reasons: unknown
}

export interface SimMeeting {
  tandemId: string
  metOn: string
  note: string
  loggedBy: 'CLIENT' | 'VOLUNTEER'
}

const MEETING_NOTES = [
  'Getroffen, Deutsch geübt.',
  'Lebenslauf angeschaut.',
  'Am Computer geübt.',
  'Stadtrundgang.',
]

/**
 * Pairs requests with matching ACTIVE volunteers through the real pairing and
 * lifecycle rules, so simulated tandems are always ones the product allows.
 * States cycle PROPOSED → ACTIVE → ENDED; requests of ACTIVE pairs become PAIRED.
 */
export function buildSimulatedTandems(
  requests: SimRequest[],
  volunteers: readonly SimVolunteer[],
  rng: Rng,
  newId: () => string,
  now: Date,
): { tandems: SimTandem[]; meetings: SimMeeting[]; requests: SimRequest[] } {
  const tandems: SimTandem[] = []
  const meetings: SimMeeting[] = []
  const updated = requests.map((r) => ({ ...r }))
  let turn = 0
  for (const request of updated) {
    const match = volunteers.map((v) => explainPairing(request, v)).find((s) => s !== null)
    if (!match || rng() < 0.25) continue // some requests stay open, as in life
    const base: TandemState = {
      status: 'PROPOSED',
      clientAgreedAt: null,
      volunteerAgreedAt: null,
      startsOn: null,
      reviewOn: null,
      endedAt: null,
      endedBy: null,
    }
    const kind = turn++ % 3
    let state = base
    if (kind >= 1) state = agree(agree(base, 'VOLUNTEER', now)!, 'CLIENT', now)!
    if (kind === 2) state = endTandem(state, rng() < 0.5 ? 'CLIENT' : 'VOLUNTEER', now)!
    const id = newId()
    tandems.push({
      ...state,
      id,
      requestId: request.id,
      residentId: request.residentId,
      volunteerId: match.volunteerId,
      reasons: { reasons: match.reasons, gaps: match.gaps },
    })
    if (state.status !== 'PROPOSED') request.status = 'PAIRED'
    if (state.status === 'ACTIVE') {
      meetings.push({
        tandemId: id,
        metOn: state.startsOn!,
        note: pick(rng, MEETING_NOTES),
        loggedBy: 'VOLUNTEER',
      })
    }
  }
  return { tandems, meetings, requests: updated }
}
