/**
 * Tandem lifecycle rules — pure, tested one by one (B15).
 *
 *  - a volunteer moves only along TANDEM_VOLUNTEER_TRANSITIONS, and becomes
 *    VETTED only once the intro talk and the signed code of conduct are noted;
 *  - a tandem is ACTIVE only when BOTH people said yes; before that the
 *    volunteer sees nothing that names the client;
 *  - either side may end it at any time, and no reason is asked or stored;
 *  - the meeting log is two short lines and only for a running tandem.
 */

import {
  TANDEM_FIRST_REVIEW_WEEKS,
  TANDEM_MEETING_NOTE_MAX,
  TANDEM_VOLUNTEER_TRANSITIONS,
  type TandemVolunteerStatusId,
} from '@/lib/config/tandem'

export type TandemStatusId = 'PROPOSED' | 'ACTIVE' | 'ENDED'
export type TandemPartyId = 'CLIENT' | 'VOLUNTEER' | 'COORDINATOR'

/** Checks that must be noted before a volunteer can be VETTED. */
export const CHECKS_FOR_VETTING = ['INTRO_TALK', 'CODE_OF_CONDUCT'] as const

export type VolunteerMove =
  | { ok: true; to: TandemVolunteerStatusId }
  | { ok: false; reason: 'NOT_ALLOWED' | 'CHECKS_MISSING' }

export function moveVolunteer(
  from: TandemVolunteerStatusId,
  to: TandemVolunteerStatusId,
  checksDone: readonly string[],
): VolunteerMove {
  if (!TANDEM_VOLUNTEER_TRANSITIONS[from].includes(to)) return { ok: false, reason: 'NOT_ALLOWED' }
  if (to === 'VETTED' && !CHECKS_FOR_VETTING.every((check) => checksDone.includes(check))) {
    return { ok: false, reason: 'CHECKS_MISSING' }
  }
  return { ok: true, to }
}

export interface TandemState {
  status: TandemStatusId
  clientAgreedAt: Date | null
  volunteerAgreedAt: Date | null
  startsOn: string | null
  reviewOn: string | null
  endedAt: Date | null
  endedBy: TandemPartyId | null
}

export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function addWeeks(day: string, weeks: number): string {
  const date = new Date(`${day}T12:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + weeks * 7)
  return isoDay(date)
}

/**
 * One side says yes. The tandem starts only when the second yes arrives;
 * the start date is that day and the first review follows by config.
 */
export function agree(
  state: TandemState,
  party: 'CLIENT' | 'VOLUNTEER',
  now: Date,
): TandemState | null {
  if (state.status !== 'PROPOSED') return null
  const next: TandemState = {
    ...state,
    clientAgreedAt: party === 'CLIENT' ? (state.clientAgreedAt ?? now) : state.clientAgreedAt,
    volunteerAgreedAt:
      party === 'VOLUNTEER' ? (state.volunteerAgreedAt ?? now) : state.volunteerAgreedAt,
  }
  if (next.clientAgreedAt && next.volunteerAgreedAt) {
    const startsOn = isoDay(now)
    return {
      ...next,
      status: 'ACTIVE',
      startsOn,
      reviewOn: addWeeks(startsOn, TANDEM_FIRST_REVIEW_WEEKS),
    }
  }
  return next
}

/** Saying no to a proposal, or ending a running tandem. Never asks why. */
export function endTandem(state: TandemState, party: TandemPartyId, now: Date): TandemState | null {
  if (state.status === 'ENDED') return null
  return { ...state, status: 'ENDED', endedAt: now, endedBy: party }
}

/** True once both said yes and nobody has ended it. The only state that shares anything. */
export function isShared(state: Pick<TandemState, 'status'>): boolean {
  return state.status === 'ACTIVE'
}

export type MeetingNoteCheck =
  { ok: true; note: string } | { ok: false; reason: 'EMPTY' | 'TOO_LONG' }

/** Two lines at most, `TANDEM_MEETING_NOTE_MAX` characters at most. */
export function checkMeetingNote(raw: string): MeetingNoteCheck {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const note = lines.join('\n')
  if (!note) return { ok: false, reason: 'EMPTY' }
  if (lines.length > 2 || note.length > TANDEM_MEETING_NOTE_MAX) {
    return { ok: false, reason: 'TOO_LONG' }
  }
  return { ok: true, note }
}

export function mayLogMeeting(state: Pick<TandemState, 'status'>): boolean {
  return state.status === 'ACTIVE'
}

/**
 * What a volunteer may see of the client side of a tandem.
 *
 * Before both said yes: only what is needed to decide (what they want to
 * learn, languages, when) — no name, no area, no note. After: the first name
 * and the note the client chose to write. NEVER anything from the resident
 * row: dossier, permit and housing are not reachable through this shape.
 */
export function volunteerViewOfRequest(
  state: Pick<TandemState, 'status'>,
  request: {
    shownName: string
    wants: string[]
    languages: string[]
    availability: string[]
    area: string | null
    note: string | null
  },
): {
  shownName: string | null
  wants: string[]
  languages: string[]
  availability: string[]
  area: string | null
  note: string | null
} {
  const shared = isShared(state)
  return {
    shownName: shared ? request.shownName : null,
    wants: request.wants,
    languages: request.languages,
    availability: request.availability,
    area: shared ? request.area : null,
    note: shared ? request.note : null,
  }
}
