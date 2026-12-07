/**
 * Throttles for /demo. Typing the access code is the guessable step, so it is
 * tight; signing in as a persona after unlocking is looser (people click
 * through several roles). Keyed on the LAST X-Forwarded-For hop
 * (`getClientIp`), never the first, which a caller can choose.
 */
import { MemoryStore, slidingWindow } from 'limitkit'
import { getClientIp } from '@/lib/auth/rate-limit'

export const DEMO_UNLOCK_RULE = { limit: 8, windowMs: 15 * 60 * 1000 }
export const DEMO_SIGN_IN_RULE = { limit: 40, windowMs: 15 * 60 * 1000 }

const unlockLimiter = slidingWindow(DEMO_UNLOCK_RULE, new MemoryStore())
const signInLimiter = slidingWindow(DEMO_SIGN_IN_RULE, new MemoryStore())

type Headers = { headers: { get(name: string): string | null } }

export function allowDemoUnlock(request: Headers): boolean {
  return unlockLimiter.check(getClientIp(request)).allowed
}

export function allowDemoSignIn(request: Headers): boolean {
  return signInLimiter.check(getClientIp(request)).allowed
}
