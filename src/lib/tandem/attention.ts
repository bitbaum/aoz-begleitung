/**
 * What the tandem coordination has to do now, one line per person or pair.
 * Pure. A running pair that meets never appears: professional accompaniment is
 * for the moments a pair starts, stalls or asks for it.
 */
import { TANDEM_ATTENTION_DAYS, type TandemVolunteerStatusId } from '@/lib/config/tandem'
import { isoDay, type TandemStatusId } from './lifecycle'

const DAY_MS = 86_400_000

export type AttentionKind =
  | 'TALK'
  | 'INVITE_TO_TALK'
  | 'CHECK_VOLUNTEER'
  | 'ACTIVATE_VOLUNTEER'
  | 'FIND_PARTNER'
  | 'PROPOSAL_STALE'
  | 'NO_FIRST_MEETING'
  | 'QUIET'
  | 'NOT_SIGNED_IN'

/** People who are waiting come first, then what stands still. */
export const ATTENTION_ORDER: readonly AttentionKind[] = [
  'TALK',
  'FIND_PARTNER',
  'INVITE_TO_TALK',
  'CHECK_VOLUNTEER',
  'ACTIVATE_VOLUNTEER',
  'NO_FIRST_MEETING',
  'PROPOSAL_STALE',
  'QUIET',
  'NOT_SIGNED_IN',
]

export interface AttentionItem {
  kind: AttentionKind
  /** The row on /tandems this belongs to. */
  id: string
  name: string
  since: Date
}

export interface AttentionVolunteer {
  id: string
  name: string
  status: TandemVolunteerStatusId
  createdAt: Date
  introTalkOn: string | null
  vettedAt: Date | null
  /** When their account was opened, and whether they have used it. */
  accountSince: Date | null
  signedIn: boolean
}

export interface AttentionRequest {
  id: string
  name: string
  createdAt: Date
  /** A proposal for it is waiting for answers. */
  proposed: boolean
}

export interface AttentionTandem {
  id: string
  name: string
  status: TandemStatusId
  createdAt: Date
  startsOn: string | null
  /** The last meeting held, and whether the next one lies ahead. */
  lastMetOn: string | null
  hasUpcoming: boolean
  /** The oldest "I would like to talk" nobody has dealt with. */
  talkSince: Date | null
}

function olderThan(since: Date, days: number, now: Date): boolean {
  return now.getTime() - since.getTime() >= days * DAY_MS
}

function forVolunteer(v: AttentionVolunteer, now: Date): AttentionKind | null {
  if (v.status === 'APPLIED') {
    if (!v.introTalkOn) return 'INVITE_TO_TALK'
    return v.introTalkOn <= isoDay(now) ? 'CHECK_VOLUNTEER' : null
  }
  if (v.status === 'VETTED') return 'ACTIVATE_VOLUNTEER'
  if (v.status !== 'ACTIVE' || v.signedIn || !v.accountSince) return null
  return olderThan(v.accountSince, TANDEM_ATTENTION_DAYS.signIn, now) ? 'NOT_SIGNED_IN' : null
}

function forTandem(t: AttentionTandem, now: Date): { kind: AttentionKind; since: Date } | null {
  if (t.status === 'ENDED') return null
  if (t.talkSince) return { kind: 'TALK', since: t.talkSince }
  if (t.status === 'PROPOSED') {
    return olderThan(t.createdAt, TANDEM_ATTENTION_DAYS.proposal, now)
      ? { kind: 'PROPOSAL_STALE', since: t.createdAt }
      : null
  }
  if (t.hasUpcoming) return null
  const last = t.lastMetOn ?? t.startsOn
  const since = last ? new Date(`${last}T12:00:00.000Z`) : t.createdAt
  const days = t.lastMetOn ? TANDEM_ATTENTION_DAYS.quiet : TANDEM_ATTENTION_DAYS.firstMeeting
  if (!olderThan(since, days, now)) return null
  return { kind: t.lastMetOn ? 'QUIET' : 'NO_FIRST_MEETING', since }
}

export function tandemAttention(
  input: {
    volunteers: readonly AttentionVolunteer[]
    requests: readonly AttentionRequest[]
    tandems: readonly AttentionTandem[]
  },
  now: Date,
): AttentionItem[] {
  const items: AttentionItem[] = []
  for (const v of input.volunteers) {
    const kind = forVolunteer(v, now)
    if (kind) {
      const since = kind === 'ACTIVATE_VOLUNTEER' ? (v.vettedAt ?? v.createdAt) : v.createdAt
      items.push({ kind, id: v.id, name: v.name, since })
    }
  }
  for (const r of input.requests) {
    if (!r.proposed)
      items.push({ kind: 'FIND_PARTNER', id: r.id, name: r.name, since: r.createdAt })
  }
  for (const t of input.tandems) {
    const found = forTandem(t, now)
    if (found) items.push({ ...found, id: t.id, name: t.name })
  }
  return items.sort(
    (a, b) =>
      ATTENTION_ORDER.indexOf(a.kind) - ATTENTION_ORDER.indexOf(b.kind) ||
      a.since.getTime() - b.since.getTime(),
  )
}
