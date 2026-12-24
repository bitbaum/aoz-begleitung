/**
 * The two signed tokens behind `/demo`, and the access code that opens it.
 *
 * - An UNLOCK token (cookie, 30 days) says "this browser typed DEMO_ACCESS_CODE".
 * - A TICKET (60 s, never leaves the server) says "this browser may now sign
 *   in as persona X"; AccountKit's domain-credential endpoint redeems it for a
 *   normal session (`lib/simulation/demo-credential.ts`).
 *
 * Both are HMAC-signed with a key derived from DEMO_ACCESS_CODE *and*
 * BETTER_AUTH_SECRET, so changing the access code ends every open demo door at
 * once, and neither half alone is enough to forge one. Without DEMO_ACCESS_CODE
 * the demo does not exist: nothing signs, nothing verifies, /demo is a 404.
 *
 * Pure (node:crypto only) so every rule is a unit test.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { BRAND } from '@/lib/config/brand'

type Env = Record<string, string | undefined>

export const DEMO_UNLOCK_COOKIE = 'aoz_demo'
export const DEMO_UNLOCK_TTL_MS = 30 * 24 * 60 * 60 * 1000
export const DEMO_TICKET_TTL_MS = 60 * 1000
/** Prefix of a demo ticket in AccountKit's `/sign-in/domain` credential. */
export const DEMO_CREDENTIAL_PREFIX = 'demo:'

type Purpose = 'unlock' | 'ticket'

interface Claims {
  p: Purpose
  /** Persona key, tickets only. */
  k?: string
  /** Expiry, ms since epoch. */
  e: number
}

function accessCode(env: Env): string {
  return env.DEMO_ACCESS_CODE?.trim() ?? ''
}

/** The demo exists only when its access code is configured (and accounts work). */
export function demoEnabled(env: Env = process.env): boolean {
  return accessCode(env).length > 0 && Boolean(env.BETTER_AUTH_SECRET?.trim())
}

/** Whether strangers get the password page instead of the public site. */
export function siteIsPrivate(env: Env = process.env): boolean {
  return BRAND.features.privateFront && demoEnabled(env)
}

function key(env: Env): Buffer {
  return createHmac('sha256', env.BETTER_AUTH_SECRET?.trim() ?? '')
    .update(`aoz-demo:${accessCode(env)}`)
    .digest()
}

function mac(env: Env, payload: string): string {
  return createHmac('sha256', key(env)).update(payload).digest('base64url')
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Whether a typed code is the configured access code (case-insensitive, trimmed). */
export function accessCodeMatches(input: unknown, env: Env = process.env): boolean {
  if (!demoEnabled(env) || typeof input !== 'string') return false
  return sameText(input.trim().toUpperCase(), accessCode(env).toUpperCase())
}

function sign(claims: Claims, env: Env): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
  return `${payload}.${mac(env, payload)}`
}

function verify(token: unknown, purpose: Purpose, now: number, env: Env): Claims | null {
  if (!demoEnabled(env) || typeof token !== 'string') return null
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra !== undefined) return null
  if (!sameText(signature, mac(env, payload))) return null
  let claims: Claims
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Claims
  } catch {
    return null
  }
  if (claims.p !== purpose || typeof claims.e !== 'number' || claims.e <= now) return null
  return claims
}

export function signUnlock(now: number = Date.now(), env: Env = process.env): string {
  return sign({ p: 'unlock', e: now + DEMO_UNLOCK_TTL_MS }, env)
}

export function isUnlocked(token: unknown, now: number = Date.now(), env: Env = process.env) {
  return verify(token, 'unlock', now, env) !== null
}

export function signTicket(
  personaKey: string,
  now: number = Date.now(),
  env: Env = process.env,
): string {
  return sign({ p: 'ticket', k: personaKey, e: now + DEMO_TICKET_TTL_MS }, env)
}

/** The persona a ticket names, or null for anything else (an old login code included). */
export function personaOfTicket(
  credential: unknown,
  now: number = Date.now(),
  env: Env = process.env,
): string | null {
  if (typeof credential !== 'string' || !credential.startsWith(DEMO_CREDENTIAL_PREFIX)) return null
  const claims = verify(credential.slice(DEMO_CREDENTIAL_PREFIX.length), 'ticket', now, env)
  return claims?.k ?? null
}
