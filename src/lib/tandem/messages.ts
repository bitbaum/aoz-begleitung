/**
 * The I/O half of the tandem pair thread. Every decision is in `thread.ts`;
 * this file reads and writes, and answers `null` for a tandem the viewer may
 * not see — a caller renders that as "not found".
 */
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import { db, resident, tandem, tandemMessage, tandemVolunteer } from '@/lib/db'
import { conversationForPair, type Conversation } from '@/lib/messaging/conversation'
import {
  messageAuthor,
  messagesToMarkRead,
  type MessageParty,
  type MessageRow,
} from '@/lib/messaging/thread'
import { residentIdInWorld, type WorldViewer } from '@/lib/simulation/world'
import {
  memberParty,
  tandemThreadAccess,
  unreadByTandem,
  type TandemThreadAccess,
  type TandemThreadSubject,
  type TandemThreadViewer,
} from './thread'

const MESSAGE_COLUMNS = {
  id: true,
  authorResidentId: true,
  authorUserId: true,
  body: true,
  createdAt: true,
  readAt: true,
  replyToId: true,
} as const

/** The tandem as the rules see it, plus the names the thread shows. */
export interface LoadedTandemThread extends TandemThreadSubject {
  clientName: string
  volunteerName: string
  residentLanguages: string[]
  /** A placeholder profile has nobody behind it to mail. */
  residentPlaceholder: boolean
}

export async function loadThreadSubject(tandemId: string): Promise<LoadedTandemThread | null> {
  const row = await db.query.tandem.findFirst({
    where: eq(tandem.id, tandemId),
    columns: { id: true, status: true, residentId: true, volunteerId: true },
    with: {
      volunteer: { columns: { firstName: true, userId: true, isSimulated: true } },
      // The client is shown by the first name THEY chose for the tandem.
      request: { columns: { shownName: true } },
    },
  })
  if (!row) return null
  const client = await db.query.resident.findFirst({
    where: eq(resident.id, row.residentId),
    columns: { isSimulated: true, languages: true, isPlaceholder: true },
  })
  if (!client) return null
  return {
    id: row.id,
    status: row.status,
    residentId: row.residentId,
    volunteerId: row.volunteerId,
    volunteerUserId: row.volunteer.userId,
    residentSimulated: client.isSimulated,
    volunteerSimulated: row.volunteer.isSimulated,
    clientName: row.request.shownName,
    volunteerName: row.volunteer.firstName,
    residentLanguages: client.languages ?? [],
    residentPlaceholder: client.isPlaceholder,
  }
}

/** The tandem and the viewer's access to it, or null when they have none. */
export async function openThread(
  tandemId: string,
  viewer: TandemThreadViewer,
): Promise<{ subject: LoadedTandemThread; access: Exclude<TandemThreadAccess, null> } | null> {
  const subject = await loadThreadSubject(tandemId)
  if (!subject) return null
  const access = tandemThreadAccess(subject, viewer)
  return access ? { subject, access } : null
}

/** The signed-in client as a thread viewer. */
export async function clientViewer(residentId: string): Promise<TandemThreadViewer | null> {
  const row = await db.query.resident.findFirst({
    where: eq(resident.id, residentId),
    columns: { id: true, isSimulated: true },
  })
  return row ? { kind: 'CLIENT', residentId: row.id, isSimulated: row.isSimulated } : null
}

/** The signed-in volunteer (by their TANDEM account) as a thread viewer. */
export async function volunteerViewer(userId: string): Promise<TandemThreadViewer | null> {
  const row = await db.query.tandemVolunteer.findFirst({
    where: eq(tandemVolunteer.userId, userId),
    columns: { id: true, isSimulated: true },
  })
  return row
    ? { kind: 'VOLUNTEER', volunteerId: row.id, userId, isSimulated: row.isSimulated }
    : null
}

export async function loadTandemMessages(tandemId: string): Promise<MessageRow[]> {
  return db.query.tandemMessage.findMany({
    where: eq(tandemMessage.tandemId, tandemId),
    orderBy: [asc(tandemMessage.createdAt)],
    columns: MESSAGE_COLUMNS,
  })
}

export async function appendTandemMessage(
  tandemId: string,
  party: MessageParty,
  body: string,
  replyToId: string | null = null,
): Promise<MessageRow> {
  // Only a message of this pair can be answered here.
  const answered = replyToId
    ? await db.query.tandemMessage.findFirst({
        where: and(eq(tandemMessage.id, replyToId), eq(tandemMessage.tandemId, tandemId)),
        columns: { id: true },
      })
    : undefined
  const [row] = await db
    .insert(tandemMessage)
    .values({
      tandemId,
      body: body.trim(),
      replyToId: answered?.id ?? null,
      ...messageAuthor(party),
    })
    .returning({
      id: tandemMessage.id,
      authorResidentId: tandemMessage.authorResidentId,
      authorUserId: tandemMessage.authorUserId,
      body: tandemMessage.body,
      createdAt: tandemMessage.createdAt,
      readAt: tandemMessage.readAt,
      replyToId: tandemMessage.replyToId,
    })
  return row!
}

/** A member opening the thread reads the other member's messages. */
async function markRead(rows: MessageRow[], party: MessageParty) {
  const ids = messagesToMarkRead(rows, party)
  if (ids.length === 0) return 0
  const updated = await db
    .update(tandemMessage)
    .set({ readAt: new Date() })
    .where(inArray(tandemMessage.id, ids))
    .returning({ id: tandemMessage.id })
  return updated.length
}

/**
 * The pair's conversation for this viewer, or null when it is not theirs. A
 * member opening it has read it; the coordination's visit marks nothing.
 */
export async function openPairConversation(
  tandemId: string,
  viewer: TandemThreadViewer,
): Promise<{ subject: LoadedTandemThread; conversation: Conversation } | null> {
  const opened = await openThread(tandemId, viewer)
  if (!opened) return null
  const { subject } = opened
  const party = opened.access === 'write' ? memberParty(viewer) : null
  const rows = await loadTandemMessages(subject.id)
  if (party) await markRead(rows, party)
  return {
    subject,
    conversation: conversationForPair(
      subject,
      rows,
      { client: subject.clientName, volunteer: subject.volunteerName },
      party,
    ),
  }
}

/** The volunteer's running tandems, by the first name the client chose. */
export async function volunteerThreads(
  viewer: Extract<TandemThreadViewer, { kind: 'VOLUNTEER' }>,
): Promise<{ id: string; clientName: string }[]> {
  const rows = await db.query.tandem.findMany({
    where: and(
      eq(tandem.volunteerId, viewer.volunteerId),
      eq(tandem.status, 'ACTIVE'),
      residentIdInWorld({ isSimulated: viewer.isSimulated }, tandem.residentId),
    ),
    orderBy: [desc(tandem.createdAt)],
    columns: { id: true },
    with: { request: { columns: { shownName: true } } },
  })
  return rows.map((row) => ({ id: row.id, clientName: row.request.shownName }))
}

/**
 * Unread messages per ACTIVE tandem of this member, in the member's world.
 * Drives the portal nav badge and the volunteer's per-tandem badge.
 */
export async function memberUnreadByTandem(
  viewer: Extract<TandemThreadViewer, { kind: 'CLIENT' | 'VOLUNTEER' }>,
): Promise<Map<string, number>> {
  const world: WorldViewer = { isSimulated: viewer.isSimulated }
  const tandems = await db.query.tandem.findMany({
    where: and(
      viewer.kind === 'CLIENT'
        ? eq(tandem.residentId, viewer.residentId)
        : eq(tandem.volunteerId, viewer.volunteerId),
      eq(tandem.status, 'ACTIVE'),
      residentIdInWorld(world, tandem.residentId),
    ),
    columns: { id: true },
  })
  if (tandems.length === 0) return new Map()
  const rows = await db.query.tandemMessage.findMany({
    where: and(
      inArray(
        tandemMessage.tandemId,
        tandems.map((row) => row.id),
      ),
      isNull(tandemMessage.readAt),
    ),
    columns: { tandemId: true, authorResidentId: true, authorUserId: true, readAt: true },
  })
  const party: MessageParty =
    viewer.kind === 'CLIENT'
      ? { kind: 'resident', residentId: viewer.residentId }
      : { kind: 'staff', userId: viewer.userId }
  return unreadByTandem(rows, party)
}

export function totalUnread(counts: ReadonlyMap<string, number>): number {
  let total = 0
  for (const n of counts.values()) total += n
  return total
}
