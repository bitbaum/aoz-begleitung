import { execSync } from 'node:child_process'
import fs from 'node:fs'
import { request, type FullConfig } from '@playwright/test'
import { eq } from 'drizzle-orm'
import { issueResidentClaimInvite } from '../src/lib/auth/claim-invites'
import { db, resident } from '../src/lib/db'
import { AUTH_DIR, E2E_ADMIN, E2E_CLIENTS, E2E_PASSWORD, statePath } from './people'

/**
 * Everybody signs in the way real people do: they take their account over with
 * a personal link, set a password, and the browser keeps AccountKit's session.
 * A second run on the same database finds the accounts and signs in.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use?.baseURL
  if (!baseURL) throw new Error('Playwright baseURL is not configured')
  fs.mkdirSync(AUTH_DIR, { recursive: true })

  await signIn(baseURL, 'staff', E2E_ADMIN.email, administratorToken())
  for (const [name, client] of Object.entries(E2E_CLIENTS)) {
    await signIn(baseURL, name, client.email, await clientToken(client.code))
  }
}

/** The first administrator's link, from the command a new installation uses. */
function administratorToken(): string | null {
  const output = execSync('pnpm run db:seed:admin', {
    env: { ...process.env, ADMIN_NAME: E2E_ADMIN.name, ADMIN_EMAIL: E2E_ADMIN.email },
    encoding: 'utf8',
  })
  const token = output.match(/\/claim\?token=(\S+)/)?.[1]
  return token ? decodeURIComponent(token) : null
}

async function clientToken(code: string): Promise<string | null> {
  const row = await db.query.resident.findFirst({
    where: eq(resident.code, code),
    columns: { id: true },
  })
  if (!row) throw new Error(`No client ${code}: run "pnpm run db:seed" first.`)
  const invite = await issueResidentClaimInvite(row.id, null)
  if (invite.ok) return invite.token
  if (invite.reason === 'already_claimed') return null
  throw new Error(`No link for ${code}: ${invite.reason}`)
}

async function signIn(baseURL: string, name: string, email: string, token: string | null) {
  const context = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } })
  const [route, body] = token
    ? ['/api/auth/provision/claim', { credential: `link:${token}` }]
    : ['/api/auth/sign-in/email', {}]
  // `next dev` compiles a route on its first request, which can take longer
  // than Playwright's default of 30 seconds.
  const answer = await context.post(route, {
    data: { ...body, email, password: E2E_PASSWORD },
    timeout: 120_000,
  })
  if (!answer.ok()) {
    throw new Error(`E2E sign-in as ${name}: ${answer.status()} ${await answer.text()}`)
  }
  await context.storageState({ path: statePath(name) })
  await context.dispose()
}
