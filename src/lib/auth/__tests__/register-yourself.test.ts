/**
 * Registering yourself, and using a personal link while signed in, on the real
 * schema and AccountKit: the two ways that used to end nowhere (2026-12-26).
 */
import type { PGlite } from '@electric-sql/pglite'
import {
  SHARED_DB_SETUP_TIMEOUT_MS,
  SITE,
  cookieOf,
  insertClaimLink,
  openSharedDb,
  seedAndImport,
} from './helpers/shared-db'

const holder = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: new Proxy({}, { get: (_, prop) => Reflect.get(holder.db as object, prop) }),
}))
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }))

let pg: PGlite
beforeAll(async () => {
  pg = await openSharedDb(holder)
}, SHARED_DB_SETUP_TIMEOUT_MS)
afterAll(async () => pg?.close())
beforeEach(async () => {
  vi.resetModules()
  await seedAndImport(pg)
  await pg.query(
    `INSERT INTO users (id, name, email, email_verified) VALUES ('new', '', 'new@example.test', true)`,
  )
})

const FULL = { side: null, impersonatorStaffId: null }
async function opens(sharedUserId: string) {
  const { identitiesForSession } = await import('../shared/identity')
  const { staff, resident } = await identitiesForSession(sharedUserId, FULL)
  return { staff: staff?.id ?? null, client: resident?.id ?? null, admin: staff?.isSystemAdmin }
}
async function sharedUserOf(staffId: string) {
  const { sharedUserForStaff } = await import('../shared/identity')
  return (await sharedUserForStaff(staffId))!
}
async function offerAdministration(token: string) {
  await pg.exec(`INSERT INTO "User" (id, "updatedAt", name, code, active, scope, "isSystemAdmin", "siteAccess")
    VALUES ('staff-admin', now(), 'Administration', 'AOZ-SYNTHETIC9', true, 'ALL_DOMAINS', true, 'ALL_UNITS')`)
  await insertClaimLink(pg, 'staff', 'staff-admin', token)
}

test('a sign-up is recognised as a newcomer until they open their own area', async () => {
  const { sharedAuth } = await import('../shared/runtime')
  const { sharedRequestFor } = await import('../shared/session')
  const answer = await sharedAuth.getAuth().handler(
    new Request(`${SITE}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: SITE },
      body: JSON.stringify({ name: '', email: 'self@example.test', password: 'a long sentence' }),
    }),
  )
  expect(answer.status).toBe(200)
  const headers = new Headers({ cookie: cookieOf(answer) })
  expect((await sharedRequestFor(headers)).isNewcomer).toBe(true)

  const { user } = (await sharedAuth.sessionFor(headers))!
  const { ensureOwnClientSide } = await import('../shared/own-client')
  await ensureOwnClientSide(user.id, 'Selbst Registriert')
  await ensureOwnClientSide(user.id, 'Selbst Registriert')
  const { identities, isNewcomer } = await sharedRequestFor(headers)
  expect(isNewcomer).toBe(false)
  expect(identities.staff).toBeNull()
  expect(identities.resident?.isSimulated).toBe(false)
  const files = await pg.query(
    `SELECT id FROM "Resident" WHERE "displayName" = 'Selbst Registriert'`,
  )
  expect(files.rows).toHaveLength(1)
})

test('a signed-in newcomer takes a team access with the link alone, once', async () => {
  await offerAdministration('admin-link')
  const { takeOverWithLink } = await import('../shared/take-over')
  expect(await takeOverWithLink('admin-link', 'new')).toEqual({ ok: true, side: 'staff' })
  expect(await opens('new')).toEqual({ staff: 'staff-admin', client: null, admin: true })
  expect(await takeOverWithLink('admin-link', 'new')).toEqual({ ok: false, reason: 'invalid' })
})

test('a colleague keeps their record when a link gives them the administration', async () => {
  await offerAdministration('raise-link')
  const own = await sharedUserOf('staff-code')
  const { takeOverWithLink } = await import('../shared/take-over')
  expect(await takeOverWithLink('raise-link', own)).toEqual({ ok: true, side: 'staff' })
  expect(await opens(own)).toMatchObject({ staff: 'staff-code', admin: true })
  const { rows } = await pg.query(`SELECT active FROM "User" WHERE id = 'staff-admin'`)
  expect(rows).toEqual([{ active: false }])
})

test('any other second record is refused, and its link stays usable', async () => {
  await insertClaimLink(pg, 'staff', 'staff-code', 'second-record')
  await insertClaimLink(pg, 'resident', 'resident-code', 'second-file')
  const dual = await sharedUserOf('staff-dual')
  const { takeOverWithLink } = await import('../shared/take-over')
  for (const token of ['second-record', 'second-file'])
    expect(await takeOverWithLink(token, dual)).toEqual({ ok: false, reason: 'taken' })
  expect(await opens(dual)).toMatchObject({ staff: 'staff-dual', client: 'resident-dual' })
  expect(await takeOverWithLink('second-file', 'new')).toEqual({ ok: true, side: 'resident' })
  expect(await opens('new')).toMatchObject({ staff: null, client: 'resident-code' })
})
