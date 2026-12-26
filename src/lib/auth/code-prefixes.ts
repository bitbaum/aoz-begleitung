/**
 * Record-code prefixes: pure re-exports, safe to import from anywhere, the
 * client bundle included. Codes name a record; nobody signs in with one.
 */

import { ALL_RESIDENT_CODE_PREFIXES, BRAND, LEGACY_RESIDENT_CODE_PREFIXES } from '../config/brand'

/**
 * Prefix on NEWLY ISSUED client/resident login codes, for the brand this
 * deployment runs under.
 *
 * This used to be a hardcoded `'RES-'` here, on the reasoning that "residents
 * are not the organisation". That confused the ORG's name with the PRODUCT's
 * vocabulary: the code is the person's identity on every staff list and every
 * login screen, and each register has its own word for that person —
 * Klient*in at AOZ, Mitbewohner*in in a shared flat. `RES-` was neither, and
 * being outside `brand.ts` meant it silently escaped every rebrand.
 *
 * GENERATION ONLY. Anything that must RECOGNISE a code — login, parsing,
 * redaction, cleanup — uses `ALL_RESIDENT_CODE_PREFIXES`, because codes
 * outlive the brand that issued them.
 */
export const RESIDENT_CODE_PREFIX = BRAND.residentCodePrefix

export { ALL_RESIDENT_CODE_PREFIXES, LEGACY_RESIDENT_CODE_PREFIXES }
