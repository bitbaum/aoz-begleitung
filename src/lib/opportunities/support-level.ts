/**
 * How much help a client wants with applying — read, never decided, here.
 *
 * The client chooses a support level and can change it at any time (strategy
 * §3.13): ON_MY_OWN sees a listing's contact and applies directly; WITH_A_CHECK
 * searches alone and the coach looks before it goes out; WITH_A_COACH is
 * today's model, where the coach proposes. It is what help they ASK for, never
 * a ranking of the person.
 *
 * ## Integration seam (S1 ↔ S2)
 *
 * The level is stored by stream S2 in its career-profile table, which this
 * stream does not own. `getSupportLevel` is the ONE read the board makes.
 * INTEGRATOR: wire it to S2's table (the client's own row) and delete the
 * constant fallback. Until then everyone reads WITH_A_COACH, which is exactly
 * today's behaviour — contact only after acceptance.
 */

export const SUPPORT_LEVELS = ['ON_MY_OWN', 'WITH_A_CHECK', 'WITH_A_COACH'] as const
export type SupportLevel = (typeof SUPPORT_LEVELS)[number]

/** Today's model, and the answer for anyone who has not chosen. */
export const DEFAULT_SUPPORT_LEVEL: SupportLevel = 'WITH_A_COACH'

export async function getSupportLevel(_residentId: string): Promise<SupportLevel> {
  // INTEGRATOR: read S2's career profile for this resident.
  return DEFAULT_SUPPORT_LEVEL
}

/**
 * Whether the open board may show this client a listing's contact and an
 * «apply directly» action. Only for people who chose to search on their own;
 * everyone else keeps today's rule (`maySeeContact`: after acceptance).
 */
export function mayApplyDirectly(level: SupportLevel): boolean {
  return level === 'ON_MY_OWN'
}
