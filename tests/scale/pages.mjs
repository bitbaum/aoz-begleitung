/**
 * Opens every staff page of a running installation with 100,000 people in it
 * (world.sql) and fails when one is slow, heavy or broken.
 *
 *   BASE=http://localhost:3104 node tests/scale/pages.mjs
 *
 * Signs in as the first administrator, then as a caseworker with a caseload.
 */
import { execFileSync, execSync } from 'node:child_process'

const BASE = process.env.BASE ?? 'http://localhost:3104'
/** What a person waits for a page, and what their phone has to load. */
const SECONDS = Number(process.env.SCALE_SECONDS ?? 2)
const MEGABYTES = Number(process.env.SCALE_MB ?? 1)

const EVERYBODY = [
  '/',
  '/messages',
  '/messages/r3',
  '/residents',
  '/residents?show=300',
  '/residents?q=Genet',
  '/residents?view=unplaced',
  '/residents?seat=open:JOB',
  '/residents/r3',
  '/residents/new',
  '/residents/access',
  '/approvals',
  '/opportunities',
  '/opportunities/matching',
  '/opportunities/suggestions',
  '/opportunities/o1',
  '/learning',
  '/tandems',
  '/housing',
  '/housing?q=Musterstrasse',
  '/housing/h1',
  '/placements',
  '/move-ins',
  '/transfer-requests',
  '/maintenance',
  '/maintenance/new',
  '/inspections',
  '/incidents',
  '/incidents?status=all',
  '/incidents/new',
  '/incidents/i10',
  '/chores',
  '/chores/new',
  '/rules',
  '/events',
  '/activities',
  '/surveys',
  '/marketplace',
  '/directory',
]
const ONLY_ADMIN = [
  '/matching',
  '/matching?unit=h4',
  '/matching?resident=r1',
  '/analytics',
  '/algorithm',
  '/manage',
  '/manage/people',
]

function sql(statement) {
  execFileSync('psql', [process.env.DATABASE_URL, '-qc', statement], { stdio: 'inherit' })
}

async function signIn() {
  const output = execSync('pnpm run db:seed:admin', {
    env: { ...process.env, ADMIN_NAME: 'Anna Gross', ADMIN_EMAIL: 'anna@example.test' },
    encoding: 'utf8',
  })
  const token = decodeURIComponent(output.match(/\/claim\?token=(\S+)/)[1])
  const answer = await fetch(`${BASE}/api/auth/provision/claim`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE },
    body: JSON.stringify({
      credential: `link:${token}`,
      email: 'anna@example.test',
      password: 'only-for-an-invented-world-1',
    }),
  })
  if (!answer.ok) throw new Error(`sign-in: ${answer.status} ${await answer.text()}`)
  return answer.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

async function open(path, cookie) {
  const started = performance.now()
  try {
    const answer = await fetch(BASE + path, {
      headers: { cookie },
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    })
    const body = await answer.text()
    return {
      status: answer.status,
      seconds: (performance.now() - started) / 1000,
      megabytes: Buffer.byteLength(body) / 1e6,
    }
  } catch (error) {
    return { status: error.name, seconds: (performance.now() - started) / 1000, megabytes: 0 }
  }
}

async function visit(who, paths, cookie) {
  const bad = []
  for (const path of paths) {
    // The first visit also loads the page's code; a page that gave up is not asked twice.
    const first = await open(path, cookie)
    const page = first.status === 'TimeoutError' ? first : await open(path, cookie)
    const good = page.status === 200 && page.seconds <= SECONDS && page.megabytes <= MEGABYTES
    console.log(
      `${good ? '  ' : '✘ '}${who} ${path.padEnd(30)} ${page.status} ${page.seconds.toFixed(2)}s ${page.megabytes.toFixed(2)}MB`,
    )
    if (!good) bad.push(`${who} ${path}`)
  }
  return bad
}

const cookie = await signIn()
const bad = await visit('admin', [...EVERYBODY, ...ONLY_ADMIN], cookie)

// The same person as an ordinary caseworker with their own clients.
const mine = `(SELECT id FROM "User" WHERE name = 'Anna Gross')`
sql(`UPDATE "CareAssignment" SET "staffId" = ${mine} WHERE "staffId" IN ('s1','s5')`)
sql(
  `UPDATE "User" SET role = 'SOZIALARBEIT', scope = 'OWN_DOMAIN', "isSystemAdmin" = false WHERE name = 'Anna Gross'`,
)
bad.push(...(await visit('caseworker', EVERYBODY, cookie)))

if (bad.length > 0) {
  console.error(`\n${bad.length} pages over ${SECONDS}s or ${MEGABYTES}MB:\n${bad.join('\n')}`)
  process.exit(1)
}
