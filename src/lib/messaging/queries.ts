import { residentScopeFilter, type SiteCapabilities } from '@/lib/auth/site-access'
import { hasAllDomainReach, type StaffCapabilities } from '@/lib/auth/role-policy'
import { isDirectDesk, readableDesks, type MessageDesk } from '@/lib/config/message-desks'
import {
  careAssignment,
  db,
  message as messageTable,
  messageThread,
  resident as residentTable,
  user,
} from '@/lib/db'
import { and, asc, desc, eq, inArray, isNotNull, notInArray, or, sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { RESIDENT_NAME_SELECT, residentName, type NamedResident } from '@/lib/utils/resident-name'
import { residentWorldFilter, type WorldViewer } from '@/lib/simulation/world'
import { DESK_QUEUE, firstAbout, totalRows, type QueuePage } from '@/lib/inbox/queue'
import { conversationForClient, conversationForTeam, type Conversation } from './conversation'
import {
  messageAuthor,
  messagesToMarkRead,
  unansweredMessages,
  unreadCountFor,
  type MessageParty,
  type MessageRow,
} from './thread'

/**
 * The I/O half of resident ↔ staff messaging. Everything that decides anything
 * lives in `thread.ts`; this file only reads and writes.
 */

const MESSAGE_SELECT = {
  id: true,
  authorResidentId: true,
  authorUserId: true,
  body: true,
  createdAt: true,
  readAt: true,
  replyToId: true,
} as const

/** The message columns as insert-returning shape — mirrors MESSAGE_SELECT. */
const MESSAGE_RETURNING = {
  id: messageTable.id,
  authorResidentId: messageTable.authorResidentId,
  authorUserId: messageTable.authorUserId,
  body: messageTable.body,
  createdAt: messageTable.createdAt,
  readAt: messageTable.readAt,
  replyToId: messageTable.replyToId,
} as const

const THREAD_RETURNING = {
  id: messageThread.id,
  residentId: messageThread.residentId,
  desk: messageThread.desk,
  settledAt: messageThread.settledAt,
} as const

/**
 * The resident's thread with one desk, created on first use.
 *
 * Insert-or-skip rather than "find, then create if missing": two requests
 * arriving together — a resident sending while staff open the thread — would
 * otherwise both find nothing and both insert, and the unique index would turn
 * the loser into a 500 on an ordinary action.
 */
export async function getOrCreateThread(residentId: string, desk: MessageDesk) {
  const [created] = await db
    .insert(messageThread)
    .values({ residentId, desk })
    .onConflictDoNothing({ target: [messageThread.residentId, messageThread.desk] })
    .returning(THREAD_RETURNING)
  if (created) return created

  const existing = await db.query.messageThread.findFirst({
    where: and(eq(messageThread.residentId, residentId), eq(messageThread.desk, desk)),
    columns: { id: true, residentId: true, desk: true, settledAt: true },
  })
  if (!existing) {
    // Unreachable unless the thread was deleted between the two statements.
    throw new Error(`Message thread for resident ${residentId} vanished during creation`)
  }
  return existing
}

export async function loadThreadMessages(threadId: string): Promise<MessageRow[]> {
  return db.query.message.findMany({
    where: eq(messageTable.threadId, threadId),
    orderBy: [asc(messageTable.createdAt)],
    columns: MESSAGE_SELECT,
  })
}

/**
 * Append a message and bump the thread, in one transaction.
 *
 * The bump is what a staff inbox sorts on. If the write succeeded and the bump
 * did not, the message would exist and the thread would look untouched — the
 * conversation would be invisible in the only list that surfaces it.
 */
export async function appendMessage({
  threadId,
  party,
  body,
  replyToId = null,
}: {
  threadId: string
  party: MessageParty
  body: string
  replyToId?: string | null
}) {
  return db.transaction(async (tx) => {
    // Only a message of this conversation can be answered in it.
    const answered = replyToId
      ? await tx.query.message.findFirst({
          where: and(eq(messageTable.id, replyToId), eq(messageTable.threadId, threadId)),
          columns: { id: true },
        })
      : undefined
    const [message] = await tx
      .insert(messageTable)
      .values({
        threadId,
        body: body.trim(),
        replyToId: answered?.id ?? null,
        ...messageAuthor(party),
      })
      .returning(MESSAGE_RETURNING)

    await tx
      .update(messageThread)
      .set({ updatedAt: new Date() })
      .where(eq(messageThread.id, threadId))

    return message!
  })
}

/** Mark the other side's messages read. Returns how many changed. */
async function markRead(rows: MessageRow[], party: MessageParty): Promise<number> {
  const ids = messagesToMarkRead(rows, party)
  if (ids.length === 0) return 0

  const updated = await db
    .update(messageTable)
    .set({ readAt: new Date() })
    .where(inArray(messageTable.id, ids))
    .returning({ id: messageTable.id })
  return updated.length
}

/**
 * Open a client's conversation, as one of its two sides: opening it is reading
 * it. The rows are taken before they are marked, so the screen can still say
 * where the new ones begin.
 */
async function openThread(residentId: string, desk: MessageDesk, party: MessageParty) {
  const thread = await getOrCreateThread(residentId, desk)
  const rows = await loadThreadMessages(thread.id)
  await markRead(rows, party)
  return { thread, rows }
}

export async function openAsClient(
  residentId: string,
  desk: MessageDesk,
  names: { you: string; team: string },
): Promise<Conversation> {
  const { thread, rows } = await openThread(residentId, desk, { kind: 'resident', residentId })
  return conversationForClient(thread, rows, names)
}

/** The caller has checked that this colleague may see this client (`findMessageResident`). */
export async function openAsTeam(
  resident: NamedResident & { id: string },
  desk: MessageDesk,
  staff: { id: string; name: string },
): Promise<{ conversation: Conversation; waiting: number }> {
  const { thread, rows } = await openThread(resident.id, desk, { kind: 'staff', userId: staff.id })
  const authors = [...new Set(rows.flatMap((row) => row.authorUserId ?? []))]
  const colleagues = authors.length
    ? await db.query.user.findMany({
        where: inArray(user.id, authors),
        columns: { id: true, name: true },
      })
    : []
  return {
    conversation: conversationForTeam(
      thread,
      rows,
      staff,
      residentName(resident),
      new Map(colleagues.map((row) => [row.id, row.name])),
    ),
    waiting: unansweredMessages(rows, thread.settledAt).length,
  }
}

/** How many messages are waiting for this resident. Drives the portal badge. */
export async function residentUnreadCount(residentId: string): Promise<number> {
  const threads = await clientThreads(residentId)
  return threads.reduce((sum, thread) => sum + thread.unread, 0)
}

export interface ClientThread {
  desk: MessageDesk
  unread: number
  last: { body: string; at: Date; mine: boolean } | null
}

/** Every conversation of this client that has something in it. */
export async function clientThreads(residentId: string): Promise<ClientThread[]> {
  const me = { kind: 'resident', residentId } as const
  const threads = await db.query.messageThread.findMany({
    where: eq(messageThread.residentId, residentId),
    columns: { desk: true },
    with: { messages: { orderBy: [asc(messageTable.createdAt)], columns: MESSAGE_SELECT } },
  })
  return threads.map(({ desk, messages }) => {
    const last = messages.at(-1)
    return {
      desk,
      unread: unreadCountFor(messages, me),
      last: last
        ? { body: last.body, at: last.createdAt, mine: last.authorResidentId !== null }
        : null,
    }
  })
}

/**
 * Every thread with something waiting for staff, oldest wait first.
 *
 * Ordered by the OLDEST unanswered message rather than the newest activity: a
 * question from four days ago matters more than one from an hour ago, and
 * sorting by recency buries exactly the person who has been waiting longest.
 */
/** A staff viewer: their sites, and their world (real staff vs. a /demo persona). */
type InboxViewer = SiteCapabilities & WorldViewer & StaffCapabilities & { id: string }

/**
 * Whether this colleague reads this client's conversation with this desk: the
 * holder of the seat, and while nobody who still works here holds it, every
 * colleague of the desk, so a client never writes to an empty chair.
 */
function deskIsMine(viewer: InboxViewer, desk: MessageDesk, residentId: PgColumn): SQL | undefined {
  if (!isDirectDesk(desk) || hasAllDomainReach(viewer)) return undefined
  // Not a correlated EXISTS: drizzle's relational queries rename the outer
  // table, and a reference from inside a sub-select would miss it.
  const heldBy = (condition: SQL) =>
    db
      .select({ residentId: careAssignment.residentId })
      .from(careAssignment)
      .innerJoin(user, eq(user.id, careAssignment.staffId))
      .where(and(eq(careAssignment.role, desk), condition))
  return or(
    inArray(residentId, heldBy(eq(user.id, viewer.id))),
    notInArray(residentId, heldBy(eq(user.active, true))),
  )
}

/** The conversations this colleague may read, as a condition on the thread. */
export function readableThreadWhere(viewer: InboxViewer): SQL {
  const desks = readableDesks(viewer).map((desk) =>
    and(eq(messageThread.desk, desk), deskIsMine(viewer, desk, messageThread.residentId)),
  )
  return or(...desks) ?? sql`false`
}

/**
 * Resident existence, unit scope and world are checked before opening any
 * thread: a resident of the other world is "not found".
 */
export async function findMessageResident(
  residentId: string,
  desk: MessageDesk,
  viewer: InboxViewer,
) {
  if (!readableDesks(viewer).includes(desk)) return undefined
  return db.query.resident.findFirst({
    where: and(
      eq(residentTable.id, residentId),
      deskIsMine(viewer, desk, residentTable.id),
      residentWorldFilter(viewer),
      residentScopeFilter(viewer) ?? undefined,
    ),
    columns: RESIDENT_NAME_SELECT,
  })
}

/** "No answer needed": nothing the client has written so far waits any more. */
export async function settleThread(residentId: string, desk: MessageDesk): Promise<void> {
  // `updatedAt` sorts the inbox by activity, and closing a wait is not activity.
  await db
    .update(messageThread)
    .set({ settledAt: new Date(), updatedAt: sql`${messageThread.updatedAt}` })
    .where(and(eq(messageThread.residentId, residentId), eq(messageThread.desk, desk)))
}

/** When staff last answered or said that nothing is left to answer. */
const answeredAt = sql`greatest(
  coalesce(${messageThread.settledAt}, 'epoch'),
  coalesce((
    select max(answer."createdAt") from ${messageTable} answer
    where answer."threadId" = ${messageThread.id} and answer."authorResidentId" is null
  ), 'epoch')
)`

/**
 * This colleague's conversations: who has waited longest first, then the most
 * recently active. `unansweredMessages` as SQL, because an organisation has
 * more messages than one page can read.
 */
export async function staffInbox(
  viewer: InboxViewer,
  { waitingOnly = false, ...page }: QueuePage & { waitingOnly?: boolean } = { limit: DESK_QUEUE },
) {
  const unanswered = db
    .select({
      count: sql<number>`count(*)`.mapWith(Number).as('waiting_count'),
      since: sql<Date | null>`min(${messageTable.createdAt})`
        .mapWith(messageTable.createdAt)
        .as('waiting_since'),
    })
    .from(messageTable)
    .where(
      and(
        eq(messageTable.threadId, messageThread.id),
        isNotNull(messageTable.authorResidentId),
        sql`${messageTable.createdAt} > ${answeredAt}`,
      ),
    )
    .as('unanswered')
  const last = db
    .select({ body: messageTable.body, at: messageTable.createdAt })
    .from(messageTable)
    .where(eq(messageTable.threadId, messageThread.id))
    .orderBy(desc(messageTable.createdAt))
    .limit(1)
    .as('last_message')

  const rows = await db
    .select({
      total: totalRows,
      waiting: sql<number>`count(*) filter (where ${unanswered.count} > 0) over()`.mapWith(Number),
      id: messageThread.id,
      desk: messageThread.desk,
      residentId: residentTable.id,
      code: residentTable.code,
      displayName: residentTable.displayName,
      waitingCount: unanswered.count,
      // The moment the person started waiting, not the moment anything last
      // happened in the thread.
      waitingSince: unanswered.since,
      lastMessageAt: last.at,
      lastMessagePreview: last.body,
    })
    .from(messageThread)
    .innerJoin(residentTable, eq(residentTable.id, messageThread.residentId))
    // An inner join: a conversation that was opened and never written in is none.
    .innerJoinLateral(last, sql`true`)
    .innerJoinLateral(unanswered, sql`true`)
    .where(
      and(
        readableThreadWhere(viewer),
        residentWorldFilter(viewer),
        residentScopeFilter(viewer) ?? undefined,
        waitingOnly ? sql`${unanswered.count} > 0` : undefined,
      ),
    )
    .orderBy(
      ...firstAbout(page, messageThread.residentId),
      sql`${unanswered.since} asc nulls last`,
      desc(last.at),
    )
    .limit(page.limit)

  return {
    threads: rows.map((row) => ({
      id: row.id,
      desk: row.desk,
      resident: { id: row.residentId, code: row.code, displayName: row.displayName },
      waitingCount: row.waitingCount,
      waitingSince: row.waitingSince,
      lastMessageAt: row.lastMessageAt,
      lastMessagePreview: row.lastMessagePreview,
    })),
    total: rows[0]?.total ?? 0,
    waiting: rows[0]?.waiting ?? 0,
  }
}
