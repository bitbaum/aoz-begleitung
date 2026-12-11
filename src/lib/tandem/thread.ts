/**
 * The tandem pair thread (B15): who may read it, who may write in it, and who
 * is told about a new message. Pure, so every rule is a unit test; the I/O
 * lives in `messages.ts`, the mail in `lib/notifications/tandem-messages.ts`.
 *
 *  - the two MEMBERS (client, volunteer) read and write — only while the
 *    tandem is ACTIVE. Nothing is shared before both said yes, and an ended
 *    tandem is closed to both.
 *  - the COORDINATION (`tandem:coordinate`) reads, for safeguarding, in any
 *    status — never writes, and its reading never marks anything read.
 *  - anybody else gets nothing (the caller answers "not found").
 *  - two worlds: a simulated tandem's thread exists only in the simulated
 *    world, for members and coordinators alike.
 */
import type { MessageParty } from '@/lib/messaging/thread'
import { inViewerWorld } from '@/lib/simulation/world'
import type { TandemStatusId } from './lifecycle'

export type TandemThreadViewer =
  | { kind: 'CLIENT'; residentId: string; isSimulated: boolean }
  | { kind: 'VOLUNTEER'; volunteerId: string; userId: string; isSimulated: boolean }
  | { kind: 'COORDINATOR'; isSimulated: boolean }

/** What the rules need to know about one tandem. */
export interface TandemThreadSubject {
  id: string
  status: TandemStatusId
  residentId: string
  volunteerId: string
  /** The volunteer's TANDEM account — the author id of their messages. */
  volunteerUserId: string | null
  residentSimulated: boolean
  volunteerSimulated: boolean
}

export type TandemThreadAccess = 'write' | 'read' | null

export function tandemThreadAccess(
  subject: TandemThreadSubject,
  viewer: TandemThreadViewer,
): TandemThreadAccess {
  // A pair spanning both worlds should not exist (`proposeTandem` pairs within
  // one); if it ever does, its thread belongs to neither.
  if (subject.residentSimulated !== subject.volunteerSimulated) return null
  if (!inViewerWorld(viewer, { isSimulated: subject.residentSimulated })) return null

  if (viewer.kind === 'COORDINATOR') return 'read'

  const member =
    viewer.kind === 'CLIENT'
      ? viewer.residentId === subject.residentId
      : viewer.volunteerId === subject.volunteerId && viewer.userId === subject.volunteerUserId
  if (!member) return null
  return subject.status === 'ACTIVE' ? 'write' : null
}

/** The message author/reader identity of a member. A coordinator has none. */
export function memberParty(viewer: TandemThreadViewer): MessageParty | null {
  if (viewer.kind === 'CLIENT') return { kind: 'resident', residentId: viewer.residentId }
  if (viewer.kind === 'VOLUNTEER') return { kind: 'staff', userId: viewer.userId }
  return null
}

/** Unread messages per tandem for one member, from rows still unread. */
export function unreadByTandem(
  rows: readonly {
    tandemId: string
    authorResidentId: string | null
    authorUserId: string | null
    readAt: Date | null
  }[],
  party: MessageParty,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (row.readAt !== null) continue
    const own =
      party.kind === 'resident'
        ? row.authorResidentId === party.residentId
        : row.authorUserId === party.userId
    if (own) continue
    counts.set(row.tandemId, (counts.get(row.tandemId) ?? 0) + 1)
  }
  return counts
}

/** Who is told about a message, by the side that wrote it. */
export type TandemMailRecipient =
  { kind: 'resident'; residentId: string } | { kind: 'volunteer'; userId: string }

/**
 * The OTHER member — or nobody: a simulated person is never mailed, and a
 * volunteer without an account has no address to reach.
 */
export function tandemMailRecipient(
  subject: TandemThreadSubject,
  author: 'CLIENT' | 'VOLUNTEER',
): TandemMailRecipient | null {
  if (subject.residentSimulated || subject.volunteerSimulated) return null
  if (author === 'VOLUNTEER') return { kind: 'resident', residentId: subject.residentId }
  return subject.volunteerUserId ? { kind: 'volunteer', userId: subject.volunteerUserId } : null
}

/**
 * The throttle: one mail per recipient, per tandem, per day (UTC). A burst of
 * twenty messages claims the same delivery row, so only the first one mails.
 */
export function tandemMailPeriodKey(tandemId: string, now: Date): string {
  return `tandem:${tandemId}:${now.toISOString().slice(0, 10)}`
}
