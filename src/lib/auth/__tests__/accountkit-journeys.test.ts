/**
 * Every way into the product, through the route the browser calls
 * (`/api/auth/[...all]`), on the real schema and import. Mail is captured at
 * the shared mailer; nothing is sent.
 */
import { readdirSync } from 'node:fs'
import type { PGlite } from '@electric-sql/pglite'
import { CLAIM_ERRORS } from '@bitbaum/accountkit/auth'
import {
  PASSWORD,
  SHARED_DB_SETUP_TIMEOUT_MS,
  SITE,
  cookieOf,
  insertClaimLink,
  openSharedDb,
  seedAndImport,
} from './helpers/shared-db'

const holder = vi.hoisted(() => ({ db: undefined as unknown }))

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>()
  return {
    ...actual,
    db: new Proxy({}, { get: (_, prop) => Reflect.get(holder.db as object, prop) }),
  }
})

/** Fresh for each test: the runtime decides once, on first use, whether it has mail. */
const load = async () => ({
  ...(await import('../claim-invites')),
  ...(await import('../shared/identity')),
  ...(await import('../shared/runtime')),
  ...(await import('@/app/api/auth/[...all]/route')),
})

let app: Awaited<ReturnType<typeof load>>
let pg: PGlite
let ip = 0

beforeAll(async () => {
  pg = await openSharedDb(holder)
}, SHARED_DB_SETUP_TIMEOUT_MS)

afterAll(async () => pg?.close())

beforeEach(async () => {
  vi.resetModules()
  await seedAndImport(pg)
  app = await load()
})
afterEach(() => vi.restoreAllMocks())

/** A fresh caller each time, so the per-caller limiter never decides a test. */
function headers() {
  ip += 1
  return {
    origin: SITE,
    'content-type': 'application/json',
    'x-forwarded-for': `198.51.100.${ip % 250}`,
  }
}

const post = (route: string, body: unknown) =>
  app.POST(
    new Request(`${SITE}/api/auth${route}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    }),
  )

const signIn = (email: string, password: string) => post('/sign-in/email', { email, password })

const claim = (token: string, email: string, password: string) =>
  post('/provision/claim', {
    credential: `link:${token}`,
    email,
    password,
    callbackURL: '/login?verified=1',
  })

async function signedInAs(cookie: string) {
  const session = await app.sharedAuth.sessionFor(new Headers({ cookie }))
  if (!session) return null
  return app.identitiesForSession(session.user.id, await app.readSessionScope(session.session.id))
}

/** Switch mail on and capture what would be sent. */
function withMail() {
  const sent: Array<{ kind: string; to: string; url: string }> = []
  vi.spyOn(app.sharedAuthMailer, 'configured', 'get').mockReturnValue(true)
  vi.spyOn(app.sharedAuthMailer, 'send').mockImplementation(async (kind, to, url) => {
    sent.push({ kind, to, url })
  })
  return sent
}

test('no route of our own stands in front of one of AccountKit’s', () => {
  // `/api/auth/reset-password` once did, and answered every new password with
  // 400: a file beats the catch-all.
  const theirs = Object.values(app.sharedAuth.getAuth().api).flatMap((endpoint) => {
    const path = (endpoint as { path?: string }).path
    return path ? [path.split('/')[1]] : []
  })
  expect(theirs).toContain('reset-password')
  const ours = readdirSync('src/app/api/auth', { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !/^(\[|__)/.test(entry.name))
    .map((entry) => entry.name)
  expect(ours.filter((name) => theirs.includes(name))).toEqual([])
})

test('a password opens both sides; a wrong one and an unknown address answer alike', async () => {
  const both = await signedInAs(cookieOf(await signIn('dual@example.test', PASSWORD)))
  expect([both?.staff?.id, both?.resident?.id]).toEqual(['staff-dual', 'resident-dual'])

  const wrong = await signIn('dual@example.test', 'not the password')
  const unknown = await signIn('nobody@example.test', 'not the password')
  expect(wrong.status).toBe(401)
  expect(unknown.status).toBe(wrong.status)
  expect(await unknown.json()).toEqual(await wrong.json())
  expect(cookieOf(wrong) + cookieOf(unknown)).toBe('')
})

test('a profile is claimed by its link, and a second one joins on proof', async () => {
  const password = 'synthetic resident password'
  await insertClaimLink(pg, 'resident', 'resident-code', 'client-link')
  const first = await claim('client-link', 'resident@example.test', password)
  expect((await signedInAs(cookieOf(first)))?.resident?.id).toBe('resident-code')

  await insertClaimLink(pg, 'staff', 'staff-code', 'staff-link')
  const mismatch = await claim('staff-link', 'resident@example.test', 'not that password')
  expect(mismatch.status).toBe(401)
  expect((await mismatch.json()).code).toBe(CLAIM_ERRORS.linkPasswordMismatch)

  const both = await signedInAs(
    cookieOf(await claim('staff-link', 'resident@example.test', password)),
  )
  expect([both?.staff?.id, both?.resident?.id]).toEqual(['staff-code', 'resident-code'])

  // A profile somebody already uses is not handed over again.
  await insertClaimLink(pg, 'resident', 'resident-password', 'password-link')
  const again = await claim('password-link', 'other@example.test', 'synthetic password')
  expect((await again.json()).code).toBe(CLAIM_ERRORS.alreadyClaimed)
  expect(cookieOf(again)).toBe('')
})

test('with mail: confirm before signing in, ask for the mail again, recover a password', async () => {
  const sent = withMail()
  const password = 'synthetic mailbox password'
  await insertClaimLink(pg, 'resident', 'resident-code', 'mailbox-link')
  const claimed = await claim('mailbox-link', 'mailbox@example.test', password)
  expect((await claimed.json()).status).toBe('verify_email')
  expect(cookieOf(claimed)).toBe('')

  const refused = await signIn('mailbox@example.test', password)
  expect(refused.status).toBe(403)
  expect((await refused.json()).code).toBe('EMAIL_NOT_VERIFIED')

  const again = await post('/send-verification-email', {
    email: 'mailbox@example.test',
    callbackURL: '/login?verified=1',
  })
  expect(again.status).toBe(200)

  const mail = sent.filter((m) => m.kind === 'verify').at(-1)!
  const confirmed = await app.GET(new Request(mail.url, { headers: headers() }))
  expect(confirmed.status).toBe(302)
  expect(confirmed.headers.get('location')).toContain('/login?verified=1')
  expect((await signedInAs(cookieOf(confirmed)))?.resident?.id).toBe('resident-code')

  // Recovery says the same whether or not the address has an account.
  const recover = (email: string) =>
    post('/request-password-reset', { email, redirectTo: '/login' })
  const known = await recover('password@example.test')
  const unknown = await recover('nobody@example.test')
  expect(known.status).toBe(200)
  expect(await unknown.json()).toEqual(await known.json())

  const resets = sent.filter((m) => m.kind === 'reset')
  expect(resets.map((m) => m.to)).toEqual(['password@example.test'])
  const token = new URL(resets[0].url).pathname.split('/').at(-1)!
  const newPassword = 'synthetic new password'
  // The body AccountKit's own recovery form sends.
  expect((await post('/reset-password', { token, newPassword })).status).toBe(200)
  expect((await signIn('password@example.test', newPassword)).status).toBe(200)
  expect((await signIn('password@example.test', PASSWORD)).status).toBe(401)
  expect((await post('/reset-password', { token, newPassword })).status).toBe(400)
})

test('an invited address is attached unverified, and the link knows whom it greets', async () => {
  withMail()
  await pg.exec(`INSERT INTO "User" (id, "updatedAt", name, code, active) VALUES
    ('staff-new', now(), 'Synthetic new', 'AOZ-SYNTHETIC9', true)`)
  expect(await app.attachInvitedEmail('staff', 'staff-new', 'New@Example.test')).toBe('attached')
  expect(await app.attachInvitedEmail('staff', 'staff-new', 'other@example.test')).toBe('has_email')
  expect(await app.attachInvitedEmail('staff', 'staff-code', 'dual@example.test')).toBe('taken')
  const mapped = await pg.query<{ sharedUserId: string; email: string; email_verified: boolean }>(
    `SELECT i."sharedUserId", u.email, u.email_verified FROM "AccountIdentity" i
     JOIN users u ON u.id = i."sharedUserId" WHERE i."staffId" = 'staff-new'`,
  )
  expect(mapped.rows).toEqual([
    { sharedUserId: 'aoz-staff:staff-new', email: 'new@example.test', email_verified: false },
  ])

  await insertClaimLink(pg, 'staff', 'staff-new', 'new-colleague-link')
  expect(await app.peekClaimInvite('new-colleague-link')).toEqual({
    side: 'staff',
    name: 'Synthetic new',
    email: 'new@example.test',
  })
  // A reserved placeholder address is never shown.
  await insertClaimLink(pg, 'staff', 'staff-code', 'code-colleague-link')
  expect((await app.peekClaimInvite('code-colleague-link'))?.email).toBeNull()

  const claimed = await claim('new-colleague-link', 'new@example.test', 'synthetic first password')
  expect((await claimed.json()).status).toBe('verify_email')
  // Used: it greets nobody any more, and neither does one that never existed.
  expect(await app.peekClaimInvite('new-colleague-link')).toBeNull()
  expect(await app.peekClaimInvite('no-such-link')).toBeNull()
})
