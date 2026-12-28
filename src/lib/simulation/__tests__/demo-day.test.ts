/** The daily refresh of the demo, in a real (in-memory) database. */
import type { PGlite } from '@electric-sql/pglite'
import { openSharedDb, SHARED_DB_SETUP_TIMEOUT_MS } from '@/lib/auth/__tests__/helpers/shared-db'
import type { db as appDb } from '@/lib/db'
import { demoDayIsFresh, TODAYS_VISIT, writeDemoDay } from '../demo-day'
import { personaByKey, personaCode } from '../personas'

const holder: { db: unknown } = { db: undefined }
const now = new Date('2026-12-28T08:00:00Z')
const db = () => holder.db as typeof appDb
const code = (key: string) => personaCode(personaByKey(key)!)

let pg: PGlite
beforeAll(async () => {
  pg = await openSharedDb(holder)
  const pairs = Array.from({ length: 6 }, (_, n) => n)
  await pg.exec(`
    INSERT INTO "User" (id, "updatedAt", code, name, role, "siteAccess", "isSimulated") VALUES
      ('care', now(), '${code('betreuung')}', 'Lea', 'BETREUUNG', 'ASSIGNED_UNITS', true),
      ('inspector', now(), '${code('inspektion')}', 'Peter', 'INSPEKTION', 'ASSIGNED_UNITS', true);
    INSERT INTO "HousingUnit" (id, "updatedAt", code, address, "totalBeds", "totalRooms", "sharedRooms", "privateRooms", "sharedBathrooms", "privateBathrooms", "isSimulated") VALUES
      ('sim-home', now(), 'S-1', 'Beispielweg 1', 8, 4, 4, 0, 1, 0, true),
      ('real-home', now(), 'R-1', 'Anderswo 1', 8, 4, 4, 0, 1, 0, false);
    INSERT INTO "Resident" (id, "updatedAt", code, "ageRange", gender, status, "isSimulated") VALUES
      ('selam', now(), '${code('klient')}', 'ADULT', 'FEMALE', 'PLACED', true),
      ('real', now(), 'R-9', 'ADULT', 'FEMALE', 'PLACED', false),
      ${pairs.map((n) => `('p${n}', now(), 'P-${n}', 'ADULT', 'FEMALE', 'PLACED', true)`).join(',')};
    INSERT INTO "Placement" (id, "updatedAt", "residentId", "housingUnitId", "startDate", status) VALUES
      ('pl-selam', now(), 'selam', 'sim-home', '2026-01-01', 'ACTIVE'),
      ('pl-p0', now(), 'p0', 'sim-home', '2026-10-01', 'ACTIVE'),
      ('pl-real', now(), 'real', 'real-home', '2026-10-01', 'ACTIVE');
    INSERT INTO "HouseEvent" (id, "updatedAt", "housingUnitId", title, description, "startsAt") VALUES
      ('sim-event', now(), 'sim-home', 'Znacht', 'x', '2026-11-05 17:00'),
      ('real-event', now(), 'real-home', 'Znacht', 'x', '2026-11-05 17:00');
    INSERT INTO "TandemVolunteer" (id, "updatedAt", "firstName", "lastName", email, "codeOfConductAcceptedAt", status, "isSimulated") VALUES
      ('sim-vol', now(), 'Simona', 'Frei', 'v@sim.invalid', now(), 'ACTIVE', true),
      ('real-vol', now(), 'Ruth', 'Echt', 'v@example.org', now(), 'ACTIVE', false);
    INSERT INTO "TandemRequest" (id, "updatedAt", "residentId", "shownName") VALUES
      ('req-real', now(), 'real', 'R'),
      ${pairs.map((n) => `('req-${n}', now(), 'p${n}', 'P')`).join(',')};
    INSERT INTO "Tandem" (id, "updatedAt", "requestId", "residentId", "volunteerId", reasons) VALUES
      ('t-real', now(), 'req-real', 'real', 'real-vol', '{}'),
      ${pairs.map((n) => `('t-${n}', now(), 'req-${n}', 'p${n}', 'sim-vol', '{}')`).join(',')};`)
}, SHARED_DB_SETUP_TIMEOUT_MS)
afterAll(async () => pg?.close())

const one = async <T>(sql: string) => (await pg.query<T>(sql)).rows[0]
const real = () =>
  one(`SELECT (SELECT "startsAt" FROM "HouseEvent" WHERE id = 'real-event') AS event,
    (SELECT status::text FROM "Tandem" WHERE id = 't-real') AS tandem,
    (SELECT "startDate" FROM "Placement" WHERE id = 'pl-real') AS moved,
    (SELECT count(*)::int FROM "SurveyInvitation" WHERE "residentId" = 'real') AS asked`)

it('brings an old demo to today, twice the same, and leaves the real world alone', async () => {
  const before = await real()
  expect(await demoDayIsFresh(db(), now)).toBe(false)
  await writeDemoDay(db(), now)
  await writeDemoDay(db(), now)
  expect(await demoDayIsFresh(db(), now)).toBe(true)
  expect(await real()).toEqual(before)

  // The inspector's visit is this afternoon, in the client persona's home.
  const visit = await db().query.inspection.findFirst({
    where: (row, { eq }) => eq(row.id, TODAYS_VISIT),
  })
  expect(visit).toMatchObject({ housingUnitId: 'sim-home', inspectorId: 'inspector' })
  expect(visit?.scheduledFor?.toISOString()).toBe('2026-12-28T13:00:00.000Z')

  // Three proposals wait, the others run and have met lately.
  expect(
    (
      await pg.query(
        `SELECT status::text, count(*)::int AS n FROM "Tandem" WHERE "volunteerId" = 'sim-vol' GROUP BY 1 ORDER BY 1`,
      )
    ).rows,
  ).toEqual(
    expect.arrayContaining([
      { status: 'PROPOSED', n: 3 },
      { status: 'ACTIVE', n: 3 },
    ]),
  )
  expect(
    await one(`SELECT (SELECT count(*)::int FROM "MaintenanceRequest" WHERE "reportedById" = 'selam') AS reports,
      (SELECT count(*)::int FROM "SurveyResponse") AS answers,
      (SELECT count(*)::int FROM "Survey" WHERE status = 'CLOSED') AS closed,
      (SELECT count(*)::int FROM "StaffUnit") AS seats,
      (SELECT "startsAt" > '2026-12-28' FROM "HouseEvent" WHERE id = 'sim-event') AS ahead,
      (SELECT "startDate" > '2026-12-20' FROM "Placement" WHERE id = 'pl-p0') AS moved`),
  ).toEqual({ reports: 2, answers: 28, closed: 1, seats: 2, ahead: true, moved: true })
})
