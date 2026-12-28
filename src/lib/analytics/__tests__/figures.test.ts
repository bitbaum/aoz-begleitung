/**
 * The figures that are counted in SQL, asked of a real (in-memory) database.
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

const now = new Date('2026-12-28T09:00:00Z')
let pg: PGlite

beforeAll(async () => {
  pg = await openSharedDb(holder)
  await seedAndImport(pg)
  await pg.exec(`
    DELETE FROM "Resident";
    INSERT INTO "HousingUnit" (id, "updatedAt", code, address, "totalBeds", "totalRooms",
      "sharedRooms", "privateRooms", "sharedBathrooms", "privateBathrooms", status, "isSimulated") VALUES
      ('h1', now(), 'H-1', 'Musterstrasse 1', 4, 4, 0, 4, 1, 0, 'AVAILABLE', false),
      ('h2', now(), 'H-2', 'Musterstrasse 2', 4, 4, 0, 4, 1, 0, 'CLOSED', false),
      ('sim', now(), 'H-S', 'Musterstrasse 3', 9, 4, 0, 4, 1, 0, 'AVAILABLE', true);
    INSERT INTO "Resident" (id, "createdAt", "updatedAt", code, "ageRange", gender, status, "supportLevel", "isPlaceholder", "isSimulated") VALUES
      ('r1', '2026-11-01', now(), 'P-1', 'ADULT', 'FEMALE', 'PLACED', 'STANDARD', false, false),
      ('r2', '2026-11-01', now(), 'P-2', 'ADULT', 'FEMALE', 'PLACED', 'INTENSIVE', false, false),
      ('r3', '2026-11-01', now(), 'P-3', 'ADULT', 'FEMALE', 'PLACED', 'STANDARD', true, false),
      ('r9', '2026-11-01', now(), 'P-9', 'ADULT', 'FEMALE', 'PLACED', 'STANDARD', false, true);
    INSERT INTO "Placement" (id, "updatedAt", "residentId", "housingUnitId", "startDate", "endDate", "compatibilityScore", status, "endReason", "wasPredictable", "conflictGap") VALUES
      ('p1', now(), 'r1', 'h1', '2026-12-27', NULL, 80, 'ACTIVE', NULL, NULL, NULL),
      ('p2', now(), 'r2', 'h1', '2026-06-01', NULL, 80, 'ACTIVE', NULL, NULL, NULL),
      ('p9', now(), 'r9', 'sim', '2026-06-01', NULL, 80, 'ACTIVE', NULL, NULL, NULL),
      ('e1', now(), 'r1', 'h1', '2026-01-01', '2026-01-11', 50, 'ENDED', 'CONFLICT', true, 'NOISE'),
      ('e2', now(), 'r2', 'h1', '2026-01-01', '2026-01-21', 90, 'ENDED', 'NATURAL', NULL, NULL);
    INSERT INTO "SatisfactionCheckIn" (id, "createdAt", "placementId", "checkInType", "overallSatisfaction", "roommateRelations") VALUES
      ('c1', '2026-12-27', 'p1', 'REGULAR', 5, NULL), ('c2', '2026-12-20', 'p1', 'REGULAR', 2, NULL),
      ('c3', '2026-01-05', 'e1', 'REGULAR', 2, 1), ('c4', '2026-01-06', 'e1', 'REGULAR', 3, NULL);
    INSERT INTO "Incident" (id, "updatedAt", "housingUnitId", "reportedById", date, category, type, severity, description, predictable) VALUES
      ('i1', now(), 'h1', 'r1', '2026-12-20', 'INTERPERSONAL', 'NOISE_COMPLAINT', 'LOW', 'x', true),
      ('i2', now(), 'h1', 'r1', '2026-12-21', 'INTERPERSONAL', 'NOISE_COMPLAINT', 'LOW', 'x', NULL),
      ('i3', now(), 'sim', 'r9', '2026-12-21', 'INTERPERSONAL', 'NOISE_COMPLAINT', 'LOW', 'x', NULL);
    INSERT INTO "LearningRecord" (id, "updatedAt", "recordedBy", "residentId", kind, status, title) VALUES
      ('l1', now(), 'STAFF', 'r1', 'COURSE', 'IN_PROGRESS', 'Deutsch A1'), ('l3', now(), 'STAFF', 'r3', 'COURSE', 'IN_PROGRESS', 'Deutsch A1');
    INSERT INTO "Opportunity" (id, "updatedAt", kind, title, description, organisation, status)
      VALUES ('o1', now(), 'EMPLOYMENT', 'Velowerkstatt', 'x', 'Betrieb', 'PUBLISHED');
    INSERT INTO "OpportunityApplication" (id, "createdAt", "updatedAt", "residentId", "opportunityId", stage, "createdBy", "supportedByUserId")
      VALUES ('b1', '2026-11-11', now(), 'r2', 'o1', 'APPLIED', 'STAFF', 'staff-dual');
    INSERT INTO "CareAssignment" (id, "updatedAt", "residentId", "staffId", role)
      VALUES ('a1', now(), 'r2', 'staff-dual', 'JOB')`)
}, SHARED_DB_SETUP_TIMEOUT_MS)
afterAll(async () => pg?.close())

it('counts homes, conflicts and answers of this world only', async () => {
  const { housingFigures } = await import('../housing-figures')
  const figures = await housingFigures({}, new Date('2026-12-01'), now)
  expect(figures).toMatchObject({
    // A closed home is not headroom.
    totalBeds: 4,
    occupiedBeds: 2,
    overdueCheckIns: 1,
    activePlacements: 2,
    conflicts: {
      total: 2,
      unresolved: 2,
      types: [{ key: 'NOISE_COMPLAINT', n: 2 }],
      hotspots: [{ count: 2, unit: { id: 'h1' } }],
    },
    satisfaction: { total: 2, average: '3.5', counts: [0, 1, 0, 0, 1], low: 1 },
    ended: { total: 2, conflicts: 1, explained: 1, predictable: 1, unpredictable: 0, lowScore: 1 },
    vulnerability: { total: 3 },
  })
})

it('holds the scores against what happened', async () => {
  const { calculateAlgorithmAccuracy } = await import('../algorithm-accuracy')
  const report = await calculateAlgorithmAccuracy({})
  expect(report).toMatchObject({
    totalEndedPlacements: 2,
    totalWithScores: 2,
    avgScoreConflictEnds: 50,
    avgScoreSuccessfulEnds: 90,
    predictionAccuracy: { predictableConflicts: 1, unmarked: 1, accuracy: 100 },
  })
  expect(report.tieredAccuracy.find((tier) => tier.conflictEnds === 1)).toMatchObject({
    avgSatisfaction: 2.5,
    avgDurationDays: 10,
  })
  expect(report.satisfactionCorrelation.find((tier) => tier.checkInCount === 2)).toMatchObject({
    avgRoommateRelations: 1,
  })
})

it('measures a coach on their own people, oversight on everybody, never on a placeholder', async () => {
  const { loadJobKpis, loadVolunteeringKpis } = await import('../role-kpi-queries')
  const all = await loadJobKpis({ domain: 'JOB', staffId: null, viewer: {} })
  expect(all.map((kpi) => [kpi.value, kpi.denominator])).toEqual([
    [50, 2],
    [10, 1],
    [50, 2],
    [0, 2],
  ])
  const own = await loadJobKpis({ domain: 'JOB', staffId: 'staff-dual', viewer: {} })
  expect(own[0]).toMatchObject({ value: 100, denominator: 1 })
  const volunteering = await loadVolunteeringKpis({
    domain: 'VOLUNTEERING',
    staffId: null,
    viewer: {},
  })
  expect(volunteering[0]).toMatchObject({ value: 50, denominator: 2 })
})
