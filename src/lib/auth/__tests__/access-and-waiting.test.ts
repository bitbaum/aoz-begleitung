/**
 * Rules that live in SQL, asked of a real (in-memory) database: taking an
 * access back, who still waits for an answer, and whose papers have a reviewer.
 */
import type { PGlite } from '@electric-sql/pglite'
import { eq } from 'drizzle-orm'
import { SHARED_DB_SETUP_TIMEOUT_MS, openSharedDb, seedAndImport } from './helpers/shared-db'

const holder = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>()
  return {
    ...actual,
    db: new Proxy({}, { get: (_, prop) => Reflect.get(holder.db as object, prop) }),
  }
})
vi.mock('@/lib/inbox/team-tasks', () => ({
  loadTeamTasks: async () => ({ rows: [], total: 0, totals: {} }),
}))

let pg: PGlite
beforeAll(async () => {
  pg = await openSharedDb(holder)
}, SHARED_DB_SETUP_TIMEOUT_MS)
afterAll(async () => pg?.close())
beforeEach(async () => {
  await seedAndImport(pg)
  await pg.exec(`TRUNCATE "MessageThread", "Message", "CareAssignment", "ClientInsurance" CASCADE`)
})

const staff = (id: string, role = 'BETREUUNG') =>
  ({
    id,
    role,
    scope: 'OWN_DOMAIN',
    isSystemAdmin: false,
    siteAccess: 'ALL_UNITS',
    assignedUnitIds: [],
    isSimulated: false,
  }) as never

describe('resetting an access', () => {
  it('ends a single sign-in completely, so a new link works', async () => {
    const { resetAccess } = await import('../access-reset')
    const { accessStates } = await import('../claim-invites')
    expect((await accessStates('resident', ['resident-password']))('resident-password')).toEqual({
      email: 'password@example.test',
      claimed: true,
    })
    await resetAccess('resident', 'resident-password')
    expect((await accessStates('resident', ['resident-password']))('resident-password')).toEqual({
      email: null,
      claimed: false,
    })
  })

  it('leaves the other side of a shared sign-in alone', async () => {
    const { resetAccess } = await import('../access-reset')
    const { accessStates } = await import('../claim-invites')
    await resetAccess('resident', 'resident-dual')
    expect((await accessStates('resident', ['resident-dual']))('resident-dual').claimed).toBe(false)
    expect((await accessStates('staff', ['staff-dual']))('staff-dual')).toEqual({
      email: 'dual@example.test',
      claimed: true,
    })
  })
})

describe('who waits for an answer', () => {
  const write = (id: string, from: 'client' | 'staff', minute: number) =>
    pg.query(
      `INSERT INTO "Message" (id, "threadId", "authorResidentId", "authorUserId", body, "createdAt", "readAt")
       VALUES ($1, 't1', $2, $3, 'x', $4, now())`,
      [
        id,
        from === 'client' ? 'resident-code' : null,
        from === 'staff' ? 'staff-code' : null,
        new Date(Date.UTC(2026, 11, 1, 9, minute)),
      ],
    )
  async function both() {
    const { waitingCounts } = await import('@/lib/inbox/waiting')
    const { staffInbox } = await import('@/lib/messaging/queries')
    const viewer = staff('staff-code')
    const [counts, inbox] = await Promise.all([waitingCounts(viewer), staffInbox(viewer)])
    return [counts.messages, inbox.waiting]
  }

  beforeEach(() =>
    pg.exec(
      `INSERT INTO "MessageThread" (id, "residentId", "updatedAt") VALUES ('t1', 'resident-code', now())`,
    ),
  )

  it('a message that was only read still waits; an answer ends it; a new one waits again', async () => {
    await write('m1', 'client', 0)
    expect(await both()).toEqual([1, 1])
    await write('m2', 'staff', 5)
    expect(await both()).toEqual([0, 0])
    await write('m3', 'client', 10)
    expect(await both()).toEqual([1, 1])
  })

  it('«Keine Antwort nötig» ends it until the client writes again', async () => {
    await write('m1', 'client', 0)
    const { settleThread } = await import('@/lib/messaging/queries')
    await settleThread('resident-code', 'TEAM')
    expect(await both()).toEqual([0, 0])
    await pg.exec(`UPDATE "MessageThread" SET "settledAt" = '2026-12-01 09:05:00' WHERE id = 't1'`)
    await write('m2', 'client', 10)
    expect(await both()).toEqual([1, 1])
  })
})

describe('a conversation with the job coach', () => {
  const inboxOf = async (id: string, role: string) => {
    const { staffInbox } = await import('@/lib/messaging/queries')
    return (await staffInbox(staff(id, role))).threads.map((thread) => thread.desk)
  }
  const holds = (staffId: string) =>
    pg.query(
      `INSERT INTO "CareAssignment" (id, "residentId", "staffId", role, "updatedAt")
       VALUES ('seat', 'resident-code', $1, 'JOB', now())`,
      [staffId],
    )
  beforeEach(() =>
    pg.exec(
      `INSERT INTO "MessageThread" (id, "residentId", desk, "updatedAt")
         VALUES ('team', 'resident-code', 'TEAM', now()), ('job', 'resident-code', 'JOB', now());
       INSERT INTO "Message" (id, "threadId", "authorResidentId", body)
         VALUES ('m1', 'team', 'resident-code', 'x'), ('m2', 'job', 'resident-code', 'x')`,
    ),
  )

  it('is read by the coach who holds the seat, and the household one by the care team', async () => {
    await holds('staff-code')
    expect(await inboxOf('staff-code', 'JOBCOACH')).toEqual(['JOB'])
    expect(await inboxOf('staff-dual', 'JOBCOACH')).toEqual([])
    expect(await inboxOf('staff-dual', 'BETREUUNG')).toEqual(['TEAM'])
  })

  it('is not lost while nobody holds the seat', async () => {
    expect(await inboxOf('staff-dual', 'JOBCOACH')).toEqual(['JOB'])
  })
})

describe('a client’s papers always have a reviewer', () => {
  async function seesIt(id: string, role = 'BETREUUNG') {
    const { pendingFactQueue } = await import('@/lib/client-facts/queue')
    const { factSeatsForClient, ownSeats } = await import('@/lib/client-facts/access')
    const queue = await pendingFactQueue(
      { userId: id, scope: 'OWN_DOMAIN', ownDomains: ownSeats(role) },
      staff(id, role),
    )
    const seats = await factSeatsForClient({ userId: id, role }, 'resident-code')
    return [queue.total, seats.length]
  }
  const seat = (id: string, role = 'HOUSING') =>
    pg.query(
      `INSERT INTO "CareAssignment" (id, "updatedAt", "residentId", "staffId", role)
       VALUES ('c1', now(), 'resident-code', $1, $2)`,
      [id, role],
    )

  beforeEach(() =>
    pg.exec(`INSERT INTO "ClientInsurance" (id, "updatedAt", "residentId", "insurerName", "validUntil")
      VALUES ('i1', now(), 'resident-code', 'Muster', now() + interval '10 days')`),
  )

  it('nobody holds a seat: every colleague of a reviewing domain sees it', async () => {
    expect(await seesIt('staff-code')).toEqual([1, 1])
    expect(await seesIt('staff-invited', 'SOZIALARBEIT')).toEqual([1, 1])
    expect(await seesIt('staff-invited', 'JOBCOACH')).toEqual([0, 0])
  })

  it('somebody holds it: only they do', async () => {
    await seat('staff-dual')
    expect(await seesIt('staff-dual')).toEqual([1, 1])
    expect(await seesIt('staff-code')).toEqual([0, 0])
  })

  it('the holder has left: it is everybody’s again', async () => {
    await seat('staff-dual')
    await pg.exec(`UPDATE "User" SET active = false WHERE id = 'staff-dual'`)
    expect(await seesIt('staff-code')).toEqual([1, 1])
  })

  it('nothing runs out for a rejected entry or a client who has left', async () => {
    const { expiringFacts } = await import('@/lib/client-facts/renewals')
    const { clientInsurance, db, resident } = await import('@/lib/db')
    const expiring = async () => (await expiringFacts(new Date(), staff('staff-code'))).length
    expect(await expiring()).toBe(1)
    await db.update(clientInsurance).set({ status: 'REJECTED' }).where(eq(clientInsurance.id, 'i1'))
    expect(await expiring()).toBe(0)
    await db.update(clientInsurance).set({ status: 'CONFIRMED' })
    await db.update(resident).set({ status: 'EXITED' }).where(eq(resident.id, 'resident-code'))
    expect(await expiring()).toBe(0)
  })
})
