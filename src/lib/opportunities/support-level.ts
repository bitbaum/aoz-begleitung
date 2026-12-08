/**
 * How much help a client wants with applying — read, never decided, here.
 *
 * The client chooses a support level and can change it at any time (strategy
 * §3.13): ON_MY_OWN sees a listing's contact and applies directly; WITH_A_CHECK
 * searches alone and the coach looks before it goes out; WITH_A_COACH is
 * today's model, where the coach proposes. It is what help they ASK for, never
 * a ranking of the person.
 *
 * The level lives in the client's career profile. Its vocabulary, default and
 * the one read are owned by the career module (`lib/config/career.ts`,
 * `lib/career/support-level.ts`); the board only re-exports them and adds the
 * one board rule below, so there is a single source.
 */
import { CAREER_SUPPORT_LEVELS, DEFAULT_CAREER_SUPPORT_LEVEL } from '@/lib/config/career'
import type { CareerSupportLevelId } from '@/lib/config/career'

export { getSupportLevel } from '@/lib/career/support-level'

export const SUPPORT_LEVELS = CAREER_SUPPORT_LEVELS
export type SupportLevel = CareerSupportLevelId

/** Today's model, and the answer for anyone who has not chosen. */
export const DEFAULT_SUPPORT_LEVEL: SupportLevel = DEFAULT_CAREER_SUPPORT_LEVEL

/**
 * Whether the open board may show this client a listing's contact and an
 * «apply directly» action. Only for people who chose to search on their own;
 * everyone else keeps today's rule (`maySeeContact`: after acceptance).
 */
export function mayApplyDirectly(level: SupportLevel): boolean {
  return level === 'ON_MY_OWN'
}
