/**
 * Marketplace configuration — SSOT.
 *
 * The board started as a giveaway shelf: three kinds, six categories, all of
 * them objects. But the thing people in a shared house actually pass around
 * most is not a toaster — it is half an hour. Translating a letter, watching a
 * child, carrying a wardrobe up three flights, explaining a form. Those
 * exchanges were happening in the corridor with no record, which meant the one
 * person who could help never heard that anyone needed it.
 *
 * So the market has two halves, and they are declared here rather than spread
 * across a schema, a form and a page:
 *
 *   GOODS   — a thing changes hands
 *   SERVICE — someone's time does
 *
 * MONEY: OWN GOODS MAY BE SOLD, SERVICES NEVER (owner decision, 2026-12-08).
 * The board started with no money at all. That was too strict in one place
 * and exactly right in the other, and the line between them is the point:
 *
 *   - Selling one's own second-hand belongings — a pram the child outgrew, a
 *     bike before moving — is a private sale, not employment. It needs no
 *     permit and it is how a shared house actually passes things on. So the
 *     SELL kind (GOODS) may carry a small whole-franc price, capped at
 *     MARKETPLACE_PRICE_MAX_CHF, and only while the operator leaves
 *     `BrandFeatures.marketplaceSales` on.
 *   - A paid SERVICE — "I clean your room for 20 francs" — is informal work,
 *     done by people whose permits constrain work, inside a population that
 *     cannot afford to have that go wrong. So OFFER_HELP and NEED_HELP can
 *     NEVER carry a price: refused by the config rule below, by the action,
 *     by the form (no field), and by a CHECK constraint in the database. Paid
 *     work goes through the job board — `Opportunity` — with its own permit
 *     gate. Never add a price to a service; add an Opportunity.
 *
 * WHY CATEGORY IS CONFIG AND KIND IS AN ENUM. They are not the same kind of
 * thing. A category is vocabulary: adding "Fahrrad" should be one line here,
 * never a migration — the same rule the shared-expense categories follow. A
 * kind is BEHAVIOUR: it decides who claims from whom and what the button says,
 * so a new one means new code regardless, and the database may as well refuse
 * a value the code cannot handle.
 */

import type { MarketplacePostKind, MarketplacePostStatus, MarketplaceReach } from '@/lib/db'
import type { MessageKey } from '@/lib/i18n'
import { PHOTO_LIMITS } from '@/lib/config/profile'

/** The two halves of the board. */
export type MarketplaceNature = 'GOODS' | 'SERVICE'

export const MARKETPLACE_NATURES: readonly MarketplaceNature[] = ['GOODS', 'SERVICE']

export const MARKETPLACE_NATURE_LABEL_KEYS: Record<MarketplaceNature, MessageKey> = {
  GOODS: 'marketplace.natureGoods',
  SERVICE: 'marketplace.natureService',
}

interface MarketplaceKindConfig {
  nature: MarketplaceNature
  labelKey: MessageKey
  /**
   * What the OTHER person's button says.
   *
   * The direction reverses with the kind and the words have to follow, or the
   * board asks you to "take" a request for help. On a giveaway the poster has
   * the thing and the claimer wants it; on a WANTED or a NEED_HELP the poster
   * is the one asking, and answering it means offering, not taking.
   */
  claimLabelKey: MessageKey
  /** May carry a whole-franc price. Only ever a GOODS kind (asserted in tests). */
  priced: boolean
  /** Asks the poster what they would like in return. */
  swap: boolean
}

/**
 * Every kind, keyed by the database enum so a value added to the schema without
 * a config entry fails to compile rather than rendering a blank chip.
 */
export const MARKETPLACE_KINDS: Record<MarketplacePostKind, MarketplaceKindConfig> = {
  GIVE_AWAY: {
    nature: 'GOODS',
    labelKey: 'marketplace.kindGiveAway',
    claimLabelKey: 'marketplace.claimTake',
    priced: false,
    swap: false,
  },
  LEND: {
    nature: 'GOODS',
    labelKey: 'marketplace.kindLend',
    claimLabelKey: 'marketplace.claimBorrow',
    priced: false,
    swap: false,
  },
  WANTED: {
    nature: 'GOODS',
    labelKey: 'marketplace.kindWanted',
    claimLabelKey: 'marketplace.claimHaveOne',
    priced: false,
    swap: false,
  },
  OFFER_HELP: {
    nature: 'SERVICE',
    labelKey: 'marketplace.kindOfferHelp',
    claimLabelKey: 'marketplace.claimAcceptHelp',
    priced: false,
    swap: false,
  },
  NEED_HELP: {
    nature: 'SERVICE',
    labelKey: 'marketplace.kindNeedHelp',
    claimLabelKey: 'marketplace.claimGiveHelp',
    priced: false,
    swap: false,
  },
  SELL: {
    nature: 'GOODS',
    labelKey: 'marketplace.kindSell',
    claimLabelKey: 'marketplace.claimBuy',
    priced: true,
    swap: false,
  },
  SWAP: {
    nature: 'GOODS',
    labelKey: 'marketplace.kindSwap',
    claimLabelKey: 'marketplace.claimSwap',
    priced: false,
    swap: true,
  },
}

export const MARKETPLACE_KIND_VALUES = Object.keys(MARKETPLACE_KINDS) as MarketplacePostKind[]

export function kindsOfNature(nature: MarketplaceNature): MarketplacePostKind[] {
  return MARKETPLACE_KIND_VALUES.filter((kind) => MARKETPLACE_KINDS[kind].nature === nature)
}

export function natureOfKind(kind: MarketplacePostKind): MarketplaceNature {
  return MARKETPLACE_KINDS[kind].nature
}

/**
 * Status labels, keyed by the database enum.
 *
 * A map rather than a chain of ternaries at the call site: the ternary version
 * silently renders the last branch for a status added later, and it needed an
 * `as never` cast to type-check at all — a cast is how a missing translation
 * gets past the compiler instead of stopping at it.
 */
export const MARKETPLACE_STATUS_LABEL_KEYS: Record<MarketplacePostStatus, MessageKey> = {
  OPEN: 'marketplace.statusOpen',
  CLAIMED: 'marketplace.statusClaimed',
  CLOSED: 'marketplace.statusClosed',
}

/**
 * Categories, per nature. Strings rather than an enum, so this list is the
 * only place a new one has to appear.
 *
 * `OTHER` is shared: it is the honest answer in both halves and duplicating it
 * as `OTHER_GOODS` / `OTHER_SERVICE` would put the same word twice in one
 * dropdown, which is the menu bug this whole change exists to stop.
 */
export const MARKETPLACE_CATEGORIES: Record<MarketplaceNature, readonly string[]> = {
  GOODS: [
    'FURNITURE',
    'KITCHEN',
    'CLOTHING',
    'KIDS',
    'BIKES',
    'ELECTRONICS',
    'BOOKS',
    'SPORTS',
    'OTHER',
  ],
  SERVICE: [
    'TRANSLATION',
    'MOVING',
    'CHILDCARE',
    'PAPERWORK',
    'REPAIR',
    'COOKING',
    'IT_HELP',
    'OTHER',
  ],
}

export const MARKETPLACE_CATEGORY_LABEL_KEYS: Record<string, MessageKey> = {
  FURNITURE: 'marketplace.categoryFurniture',
  KITCHEN: 'marketplace.categoryKitchen',
  CLOTHING: 'marketplace.categoryClothing',
  KIDS: 'marketplace.categoryKids',
  BIKES: 'marketplace.categoryBikes',
  ELECTRONICS: 'marketplace.categoryElectronics',
  BOOKS: 'marketplace.categoryBooks',
  SPORTS: 'marketplace.categorySports',
  TRANSLATION: 'marketplace.categoryTranslation',
  MOVING: 'marketplace.categoryMoving',
  CHILDCARE: 'marketplace.categoryChildcare',
  PAPERWORK: 'marketplace.categoryPaperwork',
  REPAIR: 'marketplace.categoryRepair',
  COOKING: 'marketplace.categoryCooking',
  IT_HELP: 'marketplace.categoryItHelp',
  // Retired from the menu (books & learning took its place); kept so a row
  // written before still renders its own label instead of "Other".
  TUTORING: 'marketplace.categoryTutoring',
  OTHER: 'marketplace.categoryOther',
}

/** Every category any nature offers, deduplicated. */
export const MARKETPLACE_CATEGORY_VALUES: readonly string[] = MARKETPLACE_NATURES.flatMap(
  (nature) => MARKETPLACE_CATEGORIES[nature],
).filter((value, index, all) => all.indexOf(value) === index)

/**
 * Is this category meaningful for this kind?
 *
 * Checked on write, because "Möbel" on an offer to translate a letter is not a
 * cosmetic mismatch — it is a row that will filter into the wrong half of the
 * board forever, and nothing downstream would ever notice.
 */
export function categoryFitsKind(kind: MarketplacePostKind, category: string): boolean {
  return MARKETPLACE_CATEGORIES[natureOfKind(kind)].includes(category)
}

/** Every kind the board offers right now: SELL only while the operator allows sales. */
export function availableKinds(salesEnabled: boolean): MarketplacePostKind[] {
  return MARKETPLACE_KIND_VALUES.filter((kind) => salesEnabled || !MARKETPLACE_KINDS[kind].priced)
}

// ── Money ────────────────────────────────────────────────────────────────

/** A second-hand sale between neighbours, not a shop. Mirrored by the DB CHECK. */
export const MARKETPLACE_PRICE_MAX_CHF = 500

/** ISO code for Intl formatting; kept out of the dictionaries (script tests). */
export const MARKETPLACE_CURRENCY = 'CHF'

export type PriceVerdict =
  { ok: true; priceChf: number | null } | { ok: false; reason: 'NOT_FOR_SALE' | 'INVALID' }

/**
 * The money rule, as one function the action, the form and the tests share.
 *
 * - A kind that is not `priced` (every service, every giveaway) with ANY price
 *   is refused outright — not silently dropped, because a person who typed a
 *   price on a service should be told it cannot have one.
 * - A sale while the operator has sales off is refused the same way.
 * - A sale's price is optional (NULL = price on request), a whole number of
 *   francs from 0 to MARKETPLACE_PRICE_MAX_CHF.
 */
export function checkPrice(
  kind: MarketplacePostKind,
  raw: string | null | undefined,
  salesEnabled: boolean,
): PriceVerdict {
  const text = (raw ?? '').trim()
  const priced = MARKETPLACE_KINDS[kind].priced
  if (priced && !salesEnabled) return { ok: false, reason: 'NOT_FOR_SALE' }
  if (!text) return { ok: true, priceChf: null }
  if (!priced) return { ok: false, reason: 'NOT_FOR_SALE' }
  if (!/^\d{1,4}$/.test(text)) return { ok: false, reason: 'INVALID' }
  const value = Number(text)
  if (value > MARKETPLACE_PRICE_MAX_CHF) return { ok: false, reason: 'INVALID' }
  return { ok: true, priceChf: value }
}

/**
 * "Free" for the free-only filter: nothing is asked in return — no price and
 * no swap. A sale at 0 francs counts as free; a sale with no price does not
 * (the price is only on request).
 */
export function isFreePost(post: { kind: MarketplacePostKind; priceChf: number | null }): boolean {
  if (MARKETPLACE_KINDS[post.kind].swap) return false
  if (MARKETPLACE_KINDS[post.kind].priced) return post.priceChf === 0
  return true
}

// ── Reach ────────────────────────────────────────────────────────────────

export const MARKETPLACE_REACH_VALUES: readonly MarketplaceReach[] = [
  'ORGANISATION',
  'BUILDING',
  'UNIT',
]

export const MARKETPLACE_DEFAULT_REACH: MarketplaceReach = 'ORGANISATION'

export const MARKETPLACE_REACH_LABEL_KEYS: Record<MarketplaceReach, MessageKey> = {
  UNIT: 'marketplace.reachUnit',
  BUILDING: 'marketplace.reachBuilding',
  ORGANISATION: 'marketplace.reachOrganisation',
}

// ── Lifetime ─────────────────────────────────────────────────────────────

/**
 * An OPEN post disappears for everybody else after this many days unless the
 * poster says it is still available. A board full of month-old offers that
 * are long gone is a board people stop believing.
 */
export const MARKETPLACE_LIFETIME_DAYS = 30

/** Show the "still available?" prompt this many days before expiry. */
export const MARKETPLACE_RENEW_PROMPT_DAYS = 5

const DAY_MS = 24 * 60 * 60 * 1000

export function expiryFrom(now: Date): Date {
  return new Date(now.getTime() + MARKETPLACE_LIFETIME_DAYS * DAY_MS)
}

/** Only an OPEN post expires: a claimed one is mid-handover, a closed one is done. */
export function isExpired(
  post: { status: MarketplacePostStatus; expiresAt: Date },
  now: Date,
): boolean {
  return post.status === 'OPEN' && post.expiresAt.getTime() <= now.getTime()
}

export function needsRenewal(
  post: { status: MarketplacePostStatus; expiresAt: Date },
  now: Date,
): boolean {
  return (
    post.status === 'OPEN' &&
    post.expiresAt.getTime() - now.getTime() <= MARKETPLACE_RENEW_PROMPT_DAYS * DAY_MS
  )
}

// ── Reports ──────────────────────────────────────────────────────────────

/** Why a resident flags a post. Vocabulary, so config rather than an enum. */
export const MARKETPLACE_REPORT_REASONS = [
  'PAID_WORK',
  'OFFENSIVE',
  'UNSAFE',
  'SPAM',
  'OTHER',
] as const
export type MarketplaceReportReason = (typeof MARKETPLACE_REPORT_REASONS)[number]

export const MARKETPLACE_REPORT_REASON_LABEL_KEYS: Record<MarketplaceReportReason, MessageKey> = {
  PAID_WORK: 'marketplace.reportPaidWork',
  OFFENSIVE: 'marketplace.reportOffensive',
  UNSAFE: 'marketplace.reportUnsafe',
  SPAM: 'marketplace.reportSpam',
  OTHER: 'marketplace.reportOther',
}

export function isReportReason(value: unknown): value is MarketplaceReportReason {
  return (
    typeof value === 'string' && (MARKETPLACE_REPORT_REASONS as readonly string[]).includes(value)
  )
}

// ── Text limits ──────────────────────────────────────────────────────────

export const MARKETPLACE_TEXT_LIMITS = {
  title: 120,
  description: 2000,
  contactNote: 200,
  swapWish: 200,
  reportNote: 500,
  hiddenReason: 300,
} as const

// ── Photos ───────────────────────────────────────────────────────────────

/** Checked server-side by `lib/marketplace/photos.ts` (size + sniffed type). */
export const MARKETPLACE_PHOTO_LIMITS = {
  maxPhotos: 3,
  /** Same per-image cap as profile photos. */
  maxBytes: PHOTO_LIMITS.maxBytes,
  allowedMimeTypes: PHOTO_LIMITS.allowedMimeTypes,
  /** Larger than an avatar: an item photo has to show the item. */
  clientMaxDimension: 1024,
  clientJpegQuality: 0.8,
} as const
