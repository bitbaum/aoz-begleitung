/**
 * Throttles for /demo. Typing the password is the guessable step, but the
 * right one counts as a try too, and a whole team opening the same invitation
 * arrives from one office network. Behind it are only invented people. Keyed on the LAST X-Forwarded-For hop
 * (`getClientIp`), never the first, which a caller can choose.
 */
import { MemoryStore, slidingWindow } from 'limitkit'
import { getClientIp } from '@/lib/auth/rate-limit'

export const DEMO_UNLOCK_RULE = { limit: 60, windowMs: 15 * 60 * 1000 }
export const DEMO_SIGN_IN_RULE = { limit: 300, windowMs: 15 * 60 * 1000 }
/** An answer at the end of a walkthrough: a team in one office, not a script. */
export const DEMO_FEEDBACK_RULE = { limit: 20, windowMs: 15 * 60 * 1000 }

const unlockLimiter = slidingWindow(DEMO_UNLOCK_RULE, new MemoryStore())
const signInLimiter = slidingWindow(DEMO_SIGN_IN_RULE, new MemoryStore())
const feedbackLimiter = slidingWindow(DEMO_FEEDBACK_RULE, new MemoryStore())

type Headers = { headers: { get(name: string): string | null } }

export function allowDemoUnlock(request: Headers): boolean {
  return unlockLimiter.check(getClientIp(request)).allowed
}

export function allowDemoSignIn(request: Headers): boolean {
  return signInLimiter.check(getClientIp(request)).allowed
}

export function allowDemoFeedback(request: Headers): boolean {
  return feedbackLimiter.check(getClientIp(request)).allowed
}
