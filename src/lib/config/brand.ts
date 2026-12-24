/**
 * Brand Configuration — SSOT
 *
 * The product is one thing; the organisation whose name is on it is another.
 * Everything user-visible that names an organisation comes from here, so
 * re-badging is one variable (`NEXT_PUBLIC_BRAND`) rather than a sweep through
 * 150 files. This file is the loader; each organisation is one file in
 * `operators/`.
 *
 * Why this exists: the software is shown to AOZ under a neutral brand, and can
 * be handed over badged as AOZ if they want it. Both must be first-class —
 * neither is a "fork" or a patch of the other.
 *
 * What is deliberately NOT in here:
 *  - infrastructure identifiers (repo, deploy app `aoz-wohnen`, domain, the
 *    `aoz_wohnen` database, systemd units). Those are addresses, not branding;
 *    renaming them means DNS, Caddy and service churn for zero user benefit.
 *  - existing resident codes. `codePrefix` applies to NEWLY generated codes
 *    only; login resolves a code by exact string, so codes issued under a
 *    previous brand keep working forever. Nobody is locked out by a rebrand.
 *  - `JWT_ISSUER` ('aoz-housing') and the theme storage key ('aoz-theme').
 *    Rebranding those would invalidate every live session and silently reset
 *    everyone's light/dark preference — a cosmetic change must not log people
 *    out. They are opaque identifiers that users never read.
 *
 * Colours are NOT a field here. They live in `globals.css` as the
 * `--color-brand-*` tokens, because a colour belongs in the stylesheet that
 * also has to express it in light mode, dark mode and at 15% opacity. A brand
 * that wants a different palette adds a `:root[data-brand='<id>']` block; a
 * brand that wants the default palette adds nothing at all.
 */

import { isPathOn, type ModuleId } from './modules'
import { aoz } from './operators/aoz'
import { muster } from './operators/muster'
import { wg } from './operators/wg'
import type { Operator } from './operators/types'

export type { BrandFeatures } from './operators/types'
export type Brand = Operator
export type BrandId = 'aoz' | 'wg' | 'muster'

export const BRANDS: Record<BrandId, Brand> = { aoz, wg, muster }

/**
 * AOZ is the default: the product IS the AOZ tool, and anything that has not
 * been told otherwise should say so. Another organisation that adopts it gets
 * its own preset here — a name of its own, never a placeholder. The neutral
 * `aozh` badge was retired on 2026-09-26 for exactly that reason: a third name
 * nobody recognised, on a product built for AOZ.
 */
export const DEFAULT_BRAND_ID: BrandId = 'aoz'

/**
 * Every code prefix any brand has ever issued.
 *
 * Consumers that must recognise codes across a rebrand — log redaction, code
 * parsing — read this rather than the active brand. Codes outlive the brand
 * that issued them, so anything matching on `BRAND.codePrefix` alone silently
 * stops working the day the name changes. That is exactly how the log
 * redactor's hardcoded /AOZ-…/ pattern would have started leaking staff codes.
 */
/**
 * Staff prefixes issued by a brand that no longer exists. `AOZH-` was minted
 * while that badge existed, and one live staff code still carries it (measured
 * 2026-09-26); login matches the exact string, so it keeps working — this list
 * keeps it redacted in logs and recognised by parsers.
 */
export const LEGACY_CODE_PREFIXES: readonly string[] = ['AOZH-']

export const ALL_CODE_PREFIXES: readonly string[] = [
  ...Object.values(BRANDS).map((brand) => brand.codePrefix),
  ...LEGACY_CODE_PREFIXES,
]

/**
 * Client/resident code prefixes issued before `residentCodePrefix` existed.
 *
 * Every code in every live database starts with `RES-`. It is retired as a
 * prefix for NEW codes and must never disappear as a prefix that RESOLVES:
 * the people holding those codes have them printed on paper, and login matches
 * the exact string. Dropping it here would lock out every existing resident on
 * the day of a rebrand — the precise failure `ALL_CODE_PREFIXES` was created
 * to prevent on the staff side.
 */
export const LEGACY_RESIDENT_CODE_PREFIXES: readonly string[] = ['RES-']

/**
 * Every client/resident prefix that must be RECOGNISED — current brands plus
 * retired ones. Anything that parses, redacts or cleans up codes reads this;
 * only code GENERATION reads `BRAND.residentCodePrefix`.
 */
export const ALL_RESIDENT_CODE_PREFIXES: readonly string[] = [
  ...Object.values(BRANDS).map((brand) => brand.residentCodePrefix),
  ...LEGACY_RESIDENT_CODE_PREFIXES,
].filter((prefix, index, all) => all.indexOf(prefix) === index)

function resolveBrandId(): BrandId {
  const configured = process.env.NEXT_PUBLIC_BRAND
  if (configured && configured in BRANDS) return configured as BrandId
  return DEFAULT_BRAND_ID
}

/** The brand this deployment runs under. Set `NEXT_PUBLIC_BRAND=aoz` to re-badge. */
export const BRAND_ID: BrandId = resolveBrandId()
export const BRAND: Brand = BRANDS[BRAND_ID]

/** Does this deployment have the module? @see modules.ts */
export const hasModule = (id: ModuleId): boolean => BRAND.modules[id]

/** Is this address part of the product this deployment runs? */
export const isAvailable = (href: string): boolean => isPathOn(href, BRAND.modules)
