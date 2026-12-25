import { type MessageParty, type MessageRow } from './thread'

/**
 * A conversation as the browser gets it: who is in it, what was said, and
 * nothing the reader has no business with (a client never receives a staff
 * member's account id). The screen is chatkit's `Messenger`.
 */
export interface ConversationMessage {
  id: string
  authorId: string
  body: string
  createdAt: string
  replyToId: string | null
}

export interface ConversationPerson {
  id: string
  name: string
  /** Up to when this person has read, or null. */
  readUpTo: string | null
}

export interface Conversation {
  id: string
  /** Its name, where that is not simply the other person's. */
  title?: string
  viewerId: string
  mayWrite: boolean
  people: ConversationPerson[]
  messages: ConversationMessage[]
}

/** The whole team, as a client sees it: one voice. */
export const TEAM_ID = 'team'
/** The coordination, reading a pair's messages. Never a participant. */
export const READER_ID = 'reader'

export function partyId(party: MessageParty): string {
  return party.kind === 'resident' ? `client:${party.residentId}` : `account:${party.userId}`
}

function authorOf(row: MessageRow): string {
  return row.authorResidentId !== null
    ? `client:${row.authorResidentId}`
    : `account:${row.authorUserId}`
}

/**
 * How far the OTHER side has read `author`'s messages: each row carries its
 * own `readAt`, the screen wants one mark per person.
 */
function readMark(rows: readonly MessageRow[], isAuthor: (row: MessageRow) => boolean) {
  return rows.reduce<string | null>(
    (mark, row) => (row.readAt && isAuthor(row) ? row.createdAt.toISOString() : mark),
    null,
  )
}

const fromClient = (row: MessageRow) => row.authorResidentId !== null
const fromAccount = (row: MessageRow) => row.authorResidentId === null

function wire(row: MessageRow, authorId: string): ConversationMessage {
  return {
    id: row.id,
    authorId,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    replyToId: row.replyToId ?? null,
  }
}

export function clientMessageForClient(row: MessageRow): ConversationMessage {
  return wire(row, fromClient(row) ? authorOf(row) : TEAM_ID)
}

export function messageForMember(row: MessageRow): ConversationMessage {
  return wire(row, authorOf(row))
}

/** A client's conversation with their team, as the client reads it. */
export function conversationForClient(
  thread: { id: string; residentId: string },
  rows: readonly MessageRow[],
  names: { you: string; team: string },
): Conversation {
  const me = partyId({ kind: 'resident', residentId: thread.residentId })
  return {
    id: thread.id,
    viewerId: me,
    mayWrite: true,
    people: [
      { id: me, name: names.you, readUpTo: readMark(rows, fromAccount) },
      { id: TEAM_ID, name: names.team, readUpTo: readMark(rows, fromClient) },
    ],
    messages: rows.map(clientMessageForClient),
  }
}

/** The same conversation for a colleague: who of the team wrote what is said. */
export function conversationForTeam(
  thread: { id: string; residentId: string },
  rows: readonly MessageRow[],
  viewer: { id: string; name: string },
  clientName: string,
  colleagues: ReadonlyMap<string, string>,
  now: Date = new Date(),
): Conversation {
  const me = partyId({ kind: 'staff', userId: viewer.id })
  const others = [...new Set(rows.flatMap((row) => row.authorUserId ?? []))].filter(
    (id) => id !== viewer.id,
  )
  return {
    id: thread.id,
    title: clientName,
    viewerId: me,
    mayWrite: true,
    people: [
      { id: me, name: viewer.name, readUpTo: readMark(rows, fromClient) },
      {
        id: partyId({ kind: 'resident', residentId: thread.residentId }),
        name: clientName,
        readUpTo: readMark(rows, fromAccount),
      },
      ...others.map((id) => ({
        id: partyId({ kind: 'staff', userId: id }),
        name: colleagues.get(id) ?? '',
        // Whether the CLIENT has read it is the question; nobody waits for a
        // colleague, so a colleague never holds a message at "sent".
        readUpTo: now.toISOString(),
      })),
    ],
    messages: rows.map(messageForMember),
  }
}

/** A tandem pair's conversation, for either of the two or for the coordination. */
export function conversationForPair(
  tandem: { id: string; residentId: string; volunteerUserId: string | null },
  rows: readonly MessageRow[],
  names: { client: string; volunteer: string },
  viewer: MessageParty | null,
): Conversation {
  return {
    id: tandem.id,
    viewerId: viewer ? partyId(viewer) : READER_ID,
    mayWrite: viewer !== null,
    people: [
      {
        id: partyId({ kind: 'resident', residentId: tandem.residentId }),
        name: names.client,
        readUpTo: readMark(rows, fromAccount),
      },
      {
        id: `account:${tandem.volunteerUserId}`,
        name: names.volunteer,
        readUpTo: readMark(rows, fromClient),
      },
    ],
    messages: rows.map(messageForMember),
  }
}
