/**
 * Whom a client can write to: the household team, their own job coach and
 * volunteering coordinator, and the person they are in a tandem with.
 */
import { and, asc, eq } from 'drizzle-orm'
import {
  DIRECT_DESKS,
  isDirectDesk,
  TEAM_DESK,
  type DirectDesk,
  type MessageDesk,
} from '@/lib/config/message-desks'
import { careAssignment, db, tandem, tandemMessage, user } from '@/lib/db'
import type { MessageKey } from '@/lib/i18n/dictionaries/de'
import { clientViewer, memberUnreadByTandem } from '@/lib/tandem/messages'
import { clientThreads, type ClientThread } from './queries'

export interface ClientDesk {
  desk: MessageDesk
  /** The one person who reads it; null for the team. */
  holder: string | null
  titleKey: MessageKey
  /** What to write about here. */
  aboutKey: MessageKey
  /** Who reads what is written here, said above the box. */
  noticeKey: MessageKey
}

const DESK_TEXT: Record<MessageDesk, Omit<ClientDesk, 'desk' | 'holder'>> = {
  TEAM: { titleKey: 'messages.staff', aboutKey: 'messages.aboutTeam', noticeKey: 'messages.reads' },
  JOB: { titleKey: 'care.job', aboutKey: 'messages.aboutJob', noticeKey: 'messages.readsOne' },
  VOLUNTEERING: {
    titleKey: 'care.volunteering',
    aboutKey: 'messages.aboutVolunteering',
    noticeKey: 'messages.readsOne',
  },
}

async function desksOf(residentId: string, threads: readonly { desk: MessageDesk }[]) {
  const seats = await db
    .select({ role: careAssignment.role, name: user.name })
    .from(careAssignment)
    .innerJoin(user, eq(user.id, careAssignment.staffId))
    .where(and(eq(careAssignment.residentId, residentId), eq(user.active, true)))
  const holder = (desk: DirectDesk) => seats.find((seat) => seat.role === desk)?.name ?? null
  // A specialist appears once somebody holds the seat, and stays while there
  // is a conversation to read.
  const direct = DIRECT_DESKS.filter(
    (desk) => holder(desk) || threads.some((thread) => thread.desk === desk),
  )
  const desks: MessageDesk[] = [TEAM_DESK, ...direct]
  return desks.map((desk): ClientDesk => ({
    desk,
    holder: isDirectDesk(desk) ? holder(desk) : null,
    ...DESK_TEXT[desk],
  }))
}

/** This desk for this client, or null when they have nobody there. */
export async function clientDesk(
  residentId: string,
  desk: MessageDesk,
): Promise<ClientDesk | null> {
  const desks = await desksOf(residentId, await clientThreads(residentId))
  return desks.find((candidate) => candidate.desk === desk) ?? null
}

export interface ClientConversationRow {
  href: string
  name: string | null
  titleKey: MessageKey
  aboutKey: MessageKey
  unread: number
  last: ClientThread['last']
}

export async function clientConversations(me: { id: string }): Promise<ClientConversationRow[]> {
  const threads = await clientThreads(me.id)
  const [desks, pairs, viewer] = await Promise.all([
    desksOf(me.id, threads),
    db.query.tandem.findMany({
      where: and(eq(tandem.residentId, me.id), eq(tandem.status, 'ACTIVE')),
      columns: { id: true },
      with: {
        volunteer: { columns: { firstName: true } },
        messages: { orderBy: [asc(tandemMessage.createdAt)] },
      },
    }),
    clientViewer(me.id),
  ])
  const unread =
    viewer?.kind === 'CLIENT' ? await memberUnreadByTandem(viewer) : new Map<string, number>()

  const rows: ClientConversationRow[] = [
    ...desks.map((desk) => {
      const thread = threads.find((candidate) => candidate.desk === desk.desk)
      return {
        href: `/portal/messages/${desk.desk.toLowerCase()}`,
        name: desk.holder,
        titleKey: desk.titleKey,
        aboutKey: desk.aboutKey,
        unread: thread?.unread ?? 0,
        last: thread?.last ?? null,
      }
    }),
    ...pairs.map((pair): ClientConversationRow => {
      const last = pair.messages.at(-1)
      return {
        href: `/portal/tandem/${pair.id}`,
        name: pair.volunteer.firstName,
        titleKey: 'tandem.title',
        aboutKey: 'messages.aboutTandem',
        unread: unread.get(pair.id) ?? 0,
        last: last
          ? { body: last.body, at: last.createdAt, mine: last.authorResidentId !== null }
          : null,
      }
    }),
  ]
  return rows.sort((a, b) => (b.last?.at.getTime() ?? 0) - (a.last?.at.getTime() ?? 0))
}
