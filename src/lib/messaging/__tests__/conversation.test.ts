import {
  READER_ID,
  TEAM_ID,
  conversationForClient,
  conversationForPair,
  conversationForTeam,
} from '../conversation'
import type { MessageRow } from '../thread'

const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 9, minute))
const row = (id: string, minute: number, over: Partial<MessageRow>): MessageRow => ({
  id,
  authorResidentId: null,
  authorUserId: null,
  body: id,
  createdAt: at(minute),
  readAt: null,
  replyToId: null,
  ...over,
})
const rows = [
  row('frage', 0, { authorResidentId: 'r1', readAt: at(3) }),
  row('antwort', 5, { authorUserId: 'u1', replyToId: 'frage', readAt: at(6) }),
  row('danke', 10, { authorResidentId: 'r1' }),
]
const thread = { id: 't1', residentId: 'r1' }

it('a client reads one team, and never a staff account id', () => {
  const seen = conversationForClient(thread, rows, { you: 'Sie', team: 'Betreuung' })
  expect(JSON.stringify(seen)).not.toContain('u1')
  expect(seen.messages.map((m) => m.authorId)).toEqual(['client:r1', TEAM_ID, 'client:r1'])
  expect(seen.messages[1].replyToId).toBe('frage')
  // Read up to the first message; the last one is still only sent.
  expect(seen.people.find((p) => p.id === TEAM_ID)?.readUpTo).toBe(at(0).toISOString())
})

it('a colleague sees who of the team answered, and what the client has read', () => {
  const seen = conversationForTeam(
    thread,
    rows,
    { id: 'u2', name: 'Kim' },
    'Client',
    new Map([['u1', 'Alex']]),
  )
  expect(seen.viewerId).toBe('account:u2')
  expect(seen.people.map((p) => p.name)).toEqual(['Kim', 'Client', 'Alex'])
  expect(seen.people[1].readUpTo).toBe(at(5).toISOString())
})

it('the coordination reads a pair without being in it', () => {
  const tandem = { ...thread, volunteerUserId: 'u1' }
  const names = { client: 'Client', volunteer: 'Freiwillige' }
  const read = conversationForPair(tandem, rows, names, null)
  expect(read).toMatchObject({ viewerId: READER_ID, mayWrite: false })
  expect(read.people.map((p) => p.id)).not.toContain(READER_ID)
  const own = conversationForPair(tandem, rows, names, { kind: 'staff', userId: 'u1' })
  expect(own).toMatchObject({ viewerId: 'account:u1', mayWrite: true })
})
