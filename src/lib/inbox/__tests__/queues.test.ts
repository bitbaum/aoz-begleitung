/**
 * The desk's queues are sorted, limited and counted in SQL. Asked of a real
 * (in-memory) database, and held against the rules the app states in
 * TypeScript wherever there are two forms of one rule.
 */
import type { PGlite } from '@electric-sql/pglite'
import {
  openSharedDb,
  seedAndImport,
  SHARED_DB_SETUP_TIMEOUT_MS,
} from '@/lib/auth/__tests__/helpers/shared-db'

const holder = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: new Proxy({}, { get: (_, prop) => Reflect.get(holder.db as object, prop) }),
}))

const viewer = {
  id: 'staff-dual',
  role: 'ADMIN',
  scope: 'ALL_DOMAINS',
  isSystemAdmin: true,
  siteAccess: 'ALL_UNITS',
  assignedUnitIds: [],
  isSimulated: false,
} as never

const now = new Date('2026-12-28T09:00:00Z')
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000)

let pg: PGlite
beforeAll(async () => {
  pg = await openSharedDb(holder)
  await seedAndImport(pg)
  await pg.exec(`
    INSERT INTO "HousingUnit" (id, "updatedAt", code, address, "totalBeds", "totalRooms",
      "sharedRooms", "privateRooms", "sharedBathrooms", "privateBathrooms", status)
    SELECT 'h' || i, now(), 'H-' || i, 'Musterstrasse ' || i, 4, 4, 0, 4, 1, 0, 'AVAILABLE'
    FROM generate_series(1, 5) i;
    INSERT INTO "Resident" (id, "createdAt", "updatedAt", code, "ageRange", gender, status, "supportLevel")
    SELECT 'r' || i, timestamp '2026-01-01' + i * interval '1 day', now(), 'P-' || i, 'ADULT', 'FEMALE',
      (CASE WHEN i <= 6 THEN 'ACTIVE' ELSE 'PLACED' END)::"ResidentStatus",
      (ARRAY['STANDARD','ELEVATED','INTENSIVE'])[1 + i % 3]::"SupportLevel"
    FROM generate_series(1, 20) i;
    INSERT INTO "Placement" (id, "updatedAt", "residentId", "housingUnitId", "startDate", "compatibilityScore", status)
    SELECT 'p' || i, now(), 'r' || i, 'h' || (1 + i % 5), timestamp '2026-12-28 08:00' - i * 3 * interval '1 day', 70, 'ACTIVE'
    FROM generate_series(7, 20) i;`)
}, SHARED_DB_SETUP_TIMEOUT_MS)
afterAll(async () => pg?.close())

it('shows a page, counts them all, and never leaves out the person somebody is looking at', async () => {
  const { unplacedQueue } = await import('@/lib/next/queues')
  await pg.exec(`UPDATE "Resident" SET status = 'EXITED' WHERE id LIKE 'resident-%'`)
  const first = await unplacedQueue(viewer, { limit: 2 })
  expect(first.total).toBe(6)
  expect(first.rows.map((row) => row.id)).toEqual(['r1', 'r2'])
  const about = await unplacedQueue(viewer, { limit: 2, about: 'r5' })
  expect(about.rows.map((row) => row.id)).toEqual(['r5', 'r1'])
})

it('calls a conversation late by the intervals the app reads', async () => {
  const { checkInQueues } = await import('@/lib/residents/check-ins')
  const { getCheckInInterval } = await import('@/lib/config/checkin-intervals')
  const { daysSinceCeil } = await import('@/lib/utils')
  const { overdue, soon, people } = await checkInQueues(viewer, now, { limit: 100 })
  const placements = await pg.query<{ id: string; level: string; start: Date }>(
    `SELECT p.id, r."supportLevel" AS level, p."startDate" AS start
     FROM "Placement" p JOIN "Resident" r ON r.id = p."residentId"`,
  )
  const left = placements.rows.map((row) => ({
    id: row.id,
    days: getCheckInInterval(row.level) - daysSinceCeil(row.start, now),
  }))
  const ids = (keep: (days: number) => boolean) =>
    left
      .filter((row) => keep(row.days))
      .map((row) => row.id)
      .sort()
  expect(overdue.rows.map((row) => row.id).sort()).toEqual(ids((days) => days < 0))
  expect(soon.rows.map((row) => row.id).sort()).toEqual(ids((days) => days >= 0 && days <= 7))
  expect(overdue.total + soon.total).toBeGreaterThan(0)
  expect(people).toBe(14)
})

it('finds exactly the moves the rule calls unfinished', async () => {
  const { listUnfinishedMoves } = await import('@/lib/housing-ops/queries')
  const { isUnfinishedMove } = await import('@/lib/housing-ops/unfinished-moves')
  // Every way a stay can end, once last and once with an older one behind it.
  await pg.exec(`
    INSERT INTO "Placement" (id, "updatedAt", "residentId", "housingUnitId", "startDate", "endDate", "compatibilityScore", status, "endReason") VALUES
      ('e1', now(), 'r1', 'h1', '2026-02-01', '2026-03-01', 70, 'TRANSFERRED', NULL),
      ('e2', now(), 'r2', 'h1', '2026-02-01', '2026-04-01', 70, 'ENDED', 'REQUEST'),
      ('e3', now(), 'r3', 'h1', '2026-02-01', '2026-03-01', 70, 'ENDED', 'CONFLICT'),
      ('e4', now(), 'r4', 'h1', '2026-02-01', '2026-03-01', 70, 'TRANSFERRED', NULL),
      ('e5', now(), 'r4', 'h2', '2026-05-01', '2026-06-01', 70, 'ENDED', 'NATURAL'),
      ('e6', now(), 'r7', 'h3', '2026-02-01', '2026-03-01', 70, 'TRANSFERRED', NULL)`)
  const { db } = await import('@/lib/db')
  const people = await db.query.resident.findMany({ with: { placements: true } })
  const expected = people.filter((row) => isUnfinishedMove(row.status, row.placements))
  const found = await listUnfinishedMoves(viewer, { limit: 100 })
  expect(found.rows.map((row) => row.residentId)).toEqual(['r1', 'r2'])
  expect(found.rows.map((row) => row.residentId).sort()).toEqual(
    expected.map((row) => row.id).sort(),
  )
  expect(found.total).toBe(2)
})

it('counts conflicts per home by weight, and the days without one', async () => {
  const { conflictPicture, criticalQueue, followUpQueue } = await import('@/lib/next/queues')
  const incident = (id: string, home: string, days: number, severity: string, due?: number) =>
    pg.query(
      `INSERT INTO "Incident" (id, "updatedAt", "housingUnitId", "reportedById", date, category, type, severity, description, "nextFollowUpDate")
       VALUES ($1, now(), $2, 'r1', $3, 'INTERPERSONAL', 'NOISE_COMPLAINT', $4, 'x', $5)`,
      [id, home, new Date(Date.now() - days * 86_400_000), severity, due ? ago(due) : null],
    )
  await incident('i1', 'h1', 4, 'LOW')
  await incident('i2', 'h1', 5, 'LOW', 2)
  await incident('i3', 'h1', 6, 'LOW')
  await incident('i4', 'h2', 4, 'CRITICAL')
  await incident('i5', 'h2', 9, 'HIGH')
  await incident('i6', 'h2', 9, 'HIGH')
  await incident('old', 'h3', 400, 'CRITICAL')
  const picture = await conflictPicture(viewer, new Date())
  expect(picture.problemUnits.map((row) => [row.code, row.problemScore])).toEqual([
    ['H-2', 20],
    ['H-1', 3],
  ])
  expect(picture.problemUnits[0]).toMatchObject({
    unresolvedCount: 3,
    primaryIssue: 'NOISE_COMPLAINT',
  })
  expect(picture.conflictFreeDays).toBeGreaterThanOrEqual(4)
  // An open critical one never ages out of sight.
  expect((await criticalQueue(viewer, now, { limit: 10 })).rows.map((row) => row.id)).toContain(
    'old',
  )
  expect(await followUpQueue(viewer, now, { limit: 10 })).toMatchObject({
    total: 1,
    rows: [{ id: 'i2', unitCode: 'H-1', daysOverdue: 2 }],
  })
})

it('keeps something urgent on the page, however many small repairs are older', async () => {
  const { repairQueue } = await import('@/lib/next/queues')
  await pg.exec(`
    INSERT INTO "MaintenanceRequest" (id, "createdAt", "updatedAt", "housingUnitId", category, title, description, priority) VALUES
      ('m1', '2026-12-01', now(), 'h1', 'PLUMBING', 'a', 'x', 'LOW'),
      ('m2', '2026-12-02', now(), 'h1', 'PLUMBING', 'b', 'x', 'LOW'),
      ('m3', '2026-12-26', now(), 'h1', 'PLUMBING', 'c', 'x', 'URGENT')`)
  const queue = await repairQueue(viewer, now, { limit: 2 })
  expect(queue.total).toBe(3)
  expect(queue.rows.map((row) => row.id)).toEqual(['m1', 'm3'])
})

it('says which periodic checks are due as the rule does', async () => {
  const { listPeriodicDue } = await import('@/lib/housing-ops/queries')
  const { periodicDueList } = await import('@/lib/housing-ops/inspections')
  await pg.exec(`
    INSERT INTO "Inspection" (id, "updatedAt", "templateId", questions, "housingUnitId", kind, status, "completedAt") VALUES
      ('k1', now(), 'x', '[]', 'h1', 'PERIODIC_FIRE_SAFETY', 'DONE', '2025-06-01'),
      ('k2', now(), 'x', '[]', 'h2', 'PERIODIC_FIRE_SAFETY', 'DONE', '2026-06-01'),
      ('k3', now(), 'x', '[]', 'h3', 'PERIODIC_FIRE_SAFETY', 'TO_SCHEDULE', NULL),
      ('k4', now(), 'x', '[]', 'h4', 'PERIODIC_FIRE_SAFETY', 'DONE', '2026-01-20')`)
  const { db } = await import('@/lib/db')
  const expected = periodicDueList({
    unitIds: ['h1', 'h2', 'h3', 'h4', 'h5'],
    inspections: (await db.query.inspection.findMany()) as never,
    now,
  })
  const key = (row: { housingUnitId: string; kind: string }) => `${row.housingUnitId}|${row.kind}`
  const due = await listPeriodicDue(viewer, now, { limit: 100 })
  expect(due.rows.map(key).sort()).toEqual(expected.map(key).sort())
  expect(due.total).toBe(expected.length)
})

it('every other queue answers a limit with rows and a total', async () => {
  const { transferQueue } = await import('@/lib/next/queues')
  const { proposalsAwaitingStaffQueue } = await import('@/lib/governance/queries')
  const { loadTeamTasks } = await import('../team-tasks')
  const { waitingApplications } = await import('../waiting')
  const { expiringQueue } = await import('@/lib/client-facts/renewals')
  const { listMoveIns, listInspectionQueue } = await import('@/lib/housing-ops/queries')
  const { listApplicationsForReview, listOpportunities } = await import('@/lib/data/opportunities')
  const { OPPORTUNITY_KINDS } = await import('@/lib/config/opportunities')
  await pg.exec(`
    INSERT INTO "Opportunity" (id, "updatedAt", kind, title, description, organisation, status)
      VALUES ('o1', now(), 'EMPLOYMENT', 'Velowerkstatt', 'x', 'Betrieb', 'PUBLISHED');
    INSERT INTO "OpportunityApplication" (id, "updatedAt", "createdAt", "residentId", "opportunityId", stage, "createdBy", "supportedByUserId", "stageChangedAt")
      SELECT 'b' || i, now(), timestamp '2026-12-01' - i * interval '1 day', 'r' || i, 'o1',
        (CASE WHEN i < 10 THEN 'INTERESTED' ELSE 'APPLIED' END)::"ApplicationStage", 'RESIDENT',
        CASE WHEN i < 10 THEN NULL ELSE 'staff-dual' END, '2026-12-01'
      FROM generate_series(7, 12) i;
    INSERT INTO "TransferRequest" (id, "updatedAt", "residentId", "currentPlacementId", reason)
      VALUES ('t1', now(), 'r8', 'p8', 'x')`)
  const page = { limit: 2, about: 'r8' }
  expect(await transferQueue(viewer, now, page)).toMatchObject({ total: 1 })
  expect(await proposalsAwaitingStaffQueue(viewer, page)).toEqual({ rows: [], total: 0 })
  const requests = await waitingApplications(viewer, page)
  expect([requests.total, requests.rows[0].residentId]).toEqual([3, 'r8'])
  expect(await expiringQueue(now, viewer, { page, clientsOf: 'staff-dual' })).toEqual({
    rows: [],
    total: 0,
  })
  // Three applications gone quiet; the page takes two of them.
  const team = await loadTeamTasks(viewer, now, page)
  expect(team.totals.quiet).toBe(3)
  expect(team.rows.filter((row) => row.kind === 'quiet')).toHaveLength(2)
  expect((await listMoveIns(viewer, now, { limit: 1 })).total).toBeGreaterThan(1)
  expect((await listInspectionQueue(viewer, ['DONE'], { limit: 1 })).total).toBe(3)
  const review = await listApplicationsForReview({ kinds: OPPORTUNITY_KINDS, viewer, perGroup: 1 })
  expect(Object.fromEntries(review.totals)).toEqual({ AWAITING: 3, APPLIED: 3 })
  // Whoever has waited longest for an answer comes first.
  expect(review.rows.map((row) => row.id)).toContain('b9')
  const found = await listOpportunities({ query: 'velowerkstat' }, viewer, 1)
  expect([found.total, found.rows[0].id]).toEqual([1, 'o1'])
})
