'use server'

import { requireStaffReader } from './read-guards'
import { revalidatePath } from 'next/cache'
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm'
import {
  db,
  marketplacePost,
  marketplaceReport,
  type MarketplacePostKind,
  type MarketplacePostStatus,
  type MarketplaceReach,
} from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { getPortalAuth } from '@/lib/portal-auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import { BRAND } from '@/lib/config/brand'
import { inViewerWorld } from '@/lib/simulation/world'
import {
  MARKETPLACE_CATEGORY_VALUES,
  MARKETPLACE_DEFAULT_REACH,
  MARKETPLACE_KINDS,
  MARKETPLACE_KIND_VALUES,
  MARKETPLACE_REACH_VALUES,
  MARKETPLACE_TEXT_LIMITS,
  availableKinds,
  categoryFitsKind,
  checkPrice,
  expiryFrom,
  isExpired,
  isFreePost,
  isReportReason,
  natureOfKind,
  type MarketplaceNature,
  type MarketplaceReportReason,
} from '@/lib/config/marketplace'
import { residentCanSeePost } from '@/lib/marketplace/visibility'
import { loadMarketplaceViewer } from '@/lib/marketplace/viewer'

export type MarketplaceReportSummary = {
  reason: MarketplaceReportReason | string
  note: string | null
  createdAt: Date
  resolved: boolean
}

export type MarketplacePostSummary = {
  id: string
  title: string
  description: string
  kind: MarketplacePostKind
  nature: MarketplaceNature
  category: string
  status: MarketplacePostStatus
  createdAt: Date
  housingUnitId: string
  housingUnitCode: string
  postedByName: string
  postedById: string
  claimedByName: string | null
  claimedById: string | null
  /** Whole francs, SELL only; null on a sale = price on request. */
  priceChf: number | null
  /** Nothing asked in return (no price, no swap). */
  isFree: boolean
  swapWish: string | null
  reach: MarketplaceReach
  expiresAt: Date
  /** OPEN past its expiry: hidden from everybody but its own household. */
  expired: boolean
  /** Gallery order. Served by /api/portal/marketplace/photos/[id] to whoever may see the post. */
  photoIds: string[]
  /**
   * Present ONLY when the reader is entitled to it — the poster, the person
   * who claimed, or staff. Everyone else gets null, and the field is dropped
   * from the row before it leaves this module rather than hidden in the JSX:
   * the payload is the leak, not the markup.
   */
  contactNote: string | null
  /** Whether the poster left a contact at all; if not, the claimer must. */
  hasContact: boolean
  /** The claimer's own note, under the same rule as `contactNote`. */
  claimContactNote: string | null
  hiddenByStaff: boolean
  hiddenReason: string | null
  /** Staff only; empty for residents. */
  reports: MarketplaceReportSummary[]
  openReportCount: number
}

export type MarketplaceActionResult = {
  success: boolean
  error?: string
  /** Marketplace-specific refusal, mapped to a translated line by the form. */
  code?: 'PRICE_NOT_ALLOWED' | 'PRICE_INVALID' | 'SALES_OFF' | 'CONTACT_NEEDED'
  id?: string
}

function parseKind(value: FormDataEntryValue | null): MarketplacePostKind | null {
  return typeof value === 'string' && (MARKETPLACE_KIND_VALUES as string[]).includes(value)
    ? (value as MarketplacePostKind)
    : null
}

function parseCategory(value: FormDataEntryValue | null): string {
  return typeof value === 'string' && MARKETPLACE_CATEGORY_VALUES.includes(value) ? value : 'OTHER'
}

function parseReach(value: FormDataEntryValue | null): MarketplaceReach {
  return typeof value === 'string' && (MARKETPLACE_REACH_VALUES as string[]).includes(value)
    ? (value as MarketplaceReach)
    : MARKETPLACE_DEFAULT_REACH
}

function text(formData: FormData, key: string, max: number): string {
  return String(formData.get(key) || '')
    .trim()
    .slice(0, max)
}

function revalidateMarketplace() {
  revalidatePath('/portal/marketplace')
  revalidatePath('/marketplace')
}

const POST_INCLUDE = {
  housingUnit: { columns: { id: true, code: true, buildingCode: true } },
  postedBy: { columns: { ...RESIDENT_NAME_SELECT, isSimulated: true } },
  claimedBy: { columns: RESIDENT_NAME_SELECT },
  photos: { columns: { id: true, position: true } },
} as const

/**
 * `db.query`'s relation typing collapses to an untyped fallback for this
 * schema, so rows are re-asserted to the shape `mapPost` consumes. The runtime
 * shape is exactly this — to-one relations come back as single objects (or
 * null), never arrays.
 */
type PostRow = Parameters<typeof mapPost>[0]

function factsOf(row: PostRow) {
  return {
    postedById: row.postedById,
    claimedById: row.claimedById,
    housingUnitId: row.housingUnit.id,
    buildingCode: row.housingUnit.buildingCode ?? null,
    isSimulated: row.postedBy.isSimulated === true,
    hiddenByStaff: row.hiddenByStaff,
    status: row.status,
    expiresAt: row.expiresAt,
    reach: row.reach,
  }
}

/**
 * The board as one reader sees it.
 *
 * `own` is everything from your own unit — including what is already claimed,
 * closed or expired, because that is your household's own record. `open` is
 * what the rest of the organisation currently has going that the reader may
 * see (`residentCanSeePost`: world, reach, OPEN and not expired), plus any post
 * the reader claimed.
 */
export async function listPortalMarketplacePosts(nature?: MarketplaceNature): Promise<{
  own: MarketplacePostSummary[]
  open: MarketplacePostSummary[]
} | null> {
  const auth = await getPortalAuth()
  if (!auth) return null
  const viewer = await loadMarketplaceViewer(auth)
  const mine = viewer.residentId

  const rows = (await db.query.marketplacePost.findMany({
    // Hidden posts reach only the two people of the arrangement (the poster
    // learns why); the full rule runs below on every row.
    where: or(
      eq(marketplacePost.hiddenByStaff, false),
      eq(marketplacePost.postedById, mine),
      eq(marketplacePost.claimedById, mine),
    ),
    with: POST_INCLUDE,
    orderBy: [desc(marketplacePost.createdAt)],
  })) as unknown as PostRow[]

  const now = new Date()
  const mapped = rows
    .filter((row) => residentCanSeePost(viewer, factsOf(row), now))
    .map((row) =>
      mapPost(row, now, {
        // Contact details reach the two people the handover is between, and
        // nobody else. Computed here, once, from the reader's identity.
        canSeeContact: row.postedById === mine || row.claimedById === mine,
      }),
    )
    .filter((post) => !nature || post.nature === nature)

  return {
    own: mapped.filter((post) => post.housingUnitId === viewer.housingUnitId),
    open: mapped.filter((post) => post.housingUnitId !== viewer.housingUnitId),
  }
}

/**
 * What the reader themselves has posted — for the portal dashboard.
 *
 * The board works end to end and tells nobody anything: someone claims your
 * wardrobe and you find out only if you happen to reopen the marketplace,
 * because there is no notification, no email, and the dashboard did not
 * mention the marketplace at all. `contactNote` — the entire mechanism by
 * which two people who matched arrange the handover — therefore sat on a page
 * nobody was sent to.
 *
 * Closed posts are excluded: a finished giveaway is not something the reader
 * has to do anything about, and a dashboard card is for what is still open.
 */
export async function listMyMarketplacePosts(): Promise<MarketplacePostSummary[]> {
  const auth = await getPortalAuth()
  if (!auth) return []

  const rows = await db.query.marketplacePost.findMany({
    where: and(
      eq(marketplacePost.postedById, auth.resident.id),
      eq(marketplacePost.hiddenByStaff, false),
      inArray(marketplacePost.status, ['OPEN', 'CLAIMED']),
    ),
    with: POST_INCLUDE,
    // Claimed first: a post someone answered is the one needing the reader's
    // attention, and it is what this card exists to surface.
    orderBy: [desc(marketplacePost.status), desc(marketplacePost.createdAt)],
  })

  const now = new Date()
  return rows.map((row) => mapPost(row as unknown as PostRow, now, { canSeeContact: true }))
}

/**
 * The moderation view: the whole board of the staff member's own world (a
 * demo persona never sees a real post, a real colleague never an invented
 * one), posts with open reports first.
 */
export async function listStaffMarketplacePosts(): Promise<MarketplacePostSummary[]> {
  const staff = await requireStaffReader()
  const rows = (await db.query.marketplacePost.findMany({
    with: {
      ...POST_INCLUDE,
      reports: { columns: { reason: true, note: true, createdAt: true, resolvedAt: true } },
    },
    orderBy: [desc(marketplacePost.createdAt)],
  })) as unknown as PostRow[]
  const now = new Date()
  // Staff moderate the board, so they read it whole — that is the job.
  return rows
    .filter((row) => inViewerWorld(staff, { isSimulated: row.postedBy.isSimulated }))
    .map((row) => mapPost(row, now, { canSeeContact: true, reports: true }))
    .sort((a, b) => Number(b.openReportCount > 0) - Number(a.openReportCount > 0))
}

function mapPost(
  row: {
    id: string
    title: string
    description: string
    kind: MarketplacePostKind
    category: string
    status: MarketplacePostStatus
    createdAt: Date
    contactNote: string | null
    claimContactNote?: string | null
    hiddenByStaff: boolean
    hiddenReason: string | null
    priceChf?: number | null
    swapWish?: string | null
    reach: MarketplaceReach
    expiresAt: Date
    housingUnit: { id: string; code: string; buildingCode?: string | null }
    postedBy: { code: string; displayName: string | null; isSimulated?: boolean | null }
    claimedBy: { code: string; displayName: string | null } | null
    postedById: string
    claimedById: string | null
    photos?: { id: string; position: number }[]
    reports?: { reason: string; note: string | null; createdAt: Date; resolvedAt: Date | null }[]
  },
  now: Date,
  viewer: { canSeeContact: boolean; reports?: boolean },
): MarketplacePostSummary {
  const priceChf = row.priceChf ?? null
  const reports = viewer.reports
    ? (row.reports ?? []).map((report) => ({
        reason: report.reason,
        note: report.note,
        createdAt: report.createdAt,
        resolved: report.resolvedAt !== null,
      }))
    : []
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    kind: row.kind,
    nature: natureOfKind(row.kind),
    category: row.category,
    status: row.status,
    createdAt: row.createdAt,
    housingUnitId: row.housingUnit.id,
    housingUnitCode: row.housingUnit.code,
    postedByName: residentName(row.postedBy),
    postedById: row.postedById,
    claimedByName: row.claimedBy ? residentName(row.claimedBy) : null,
    claimedById: row.claimedById,
    priceChf,
    isFree: isFreePost({ kind: row.kind, priceChf }),
    swapWish: row.swapWish ?? null,
    reach: row.reach,
    expiresAt: row.expiresAt,
    expired: isExpired(row, now),
    photoIds: [...(row.photos ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((photo) => photo.id),
    contactNote: viewer.canSeeContact ? row.contactNote : null,
    hasContact: Boolean(row.contactNote?.trim()),
    claimContactNote: viewer.canSeeContact ? (row.claimContactNote ?? null) : null,
    hiddenByStaff: row.hiddenByStaff,
    hiddenReason: row.hiddenReason,
    reports,
    openReportCount: reports.filter((report) => !report.resolved).length,
  }
}

export async function createMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const auth = await getPortalAuth()
  if (!auth) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }

  const title = text(formData, 'title', MARKETPLACE_TEXT_LIMITS.title)
  const description = text(formData, 'description', MARKETPLACE_TEXT_LIMITS.description)
  const contactNote = text(formData, 'contactNote', MARKETPLACE_TEXT_LIMITS.contactNote) || null
  const kind = parseKind(formData.get('kind'))
  if (!title || !description || !kind) {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }

  const salesEnabled = BRAND.features.marketplaceSales
  if (!availableKinds(salesEnabled).includes(kind)) {
    return { success: false, error: ERROR_MESSAGES.INVALID_INPUT, code: 'SALES_OFF' }
  }

  // The money rule (@see lib/config/marketplace.ts): a price on a service is
  // refused, not dropped — the person should learn that help is always free.
  const price = checkPrice(kind, formData.get('priceChf')?.toString(), salesEnabled)
  if (!price.ok) {
    return {
      success: false,
      error: ERROR_MESSAGES.INVALID_INPUT,
      code: price.reason === 'NOT_FOR_SALE' ? 'PRICE_NOT_ALLOWED' : 'PRICE_INVALID',
    }
  }

  // A furniture category on an offer to translate a letter is not a cosmetic
  // mismatch — it is a row that filters into the wrong half of the board
  // forever, and nothing downstream would ever notice. Fall back rather than
  // reject: the person wrote a real post, and losing it to a dropdown would be
  // the worse outcome.
  const requested = parseCategory(formData.get('category'))
  const category = categoryFitsKind(kind, requested) ? requested : 'OTHER'
  const swapWish = MARKETPLACE_KINDS[kind].swap
    ? text(formData, 'swapWish', MARKETPLACE_TEXT_LIMITS.swapWish) || null
    : null

  const [created] = await db
    .insert(marketplacePost)
    .values({
      housingUnitId: auth.placement.housingUnitId,
      postedById: auth.resident.id,
      title,
      description,
      contactNote,
      kind,
      category,
      priceChf: price.priceChf,
      swapWish,
      reach: parseReach(formData.get('reach')),
      expiresAt: expiryFrom(new Date()),
    })
    .returning({ id: marketplacePost.id })

  revalidateMarketplace()
  return { success: true, id: created?.id }
}

export async function claimMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const auth = await getPortalAuth()
  if (!auth) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }
  const viewer = await loadMarketplaceViewer(auth)

  const id = String(formData.get('id') || '')
  const post = (await db.query.marketplacePost.findFirst({
    where: eq(marketplacePost.id, id),
    with: POST_INCLUDE,
  })) as unknown as PostRow | undefined
  if (!post || post.status !== 'OPEN' || post.hiddenByStaff) {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }

  // You cannot answer your own advertisement. Nothing stopped this before, and
  // the result was a post marked "Übernommen von <the person who wrote it>" —
  // off the open list, unreachable by the person who might actually have
  // wanted it, and impossible to tell apart from a real match.
  if (post.postedById === viewer.residentId) {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }

  // Reach, world and expiry hold on write too: a post you were never shown
  // cannot be claimed by guessing its id.
  if (!residentCanSeePost(viewer, factsOf(post), new Date())) {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }

  const claimContactNote =
    text(formData, 'claimContactNote', MARKETPLACE_TEXT_LIMITS.contactNote) || null

  // Two people who cannot reach each other cannot hand anything over, so one
  // of them has to say how.
  if (!claimContactNote && !post.contactNote?.trim()) {
    return { success: false, error: ERROR_MESSAGES.INVALID_INPUT, code: 'CONTACT_NEEDED' }
  }

  // Conditional on still being OPEN, so two people pressing at once produces
  // one winner rather than a silent overwrite of the first claim.
  const claimed = await db
    .update(marketplacePost)
    .set({
      status: 'CLAIMED',
      claimedById: viewer.residentId,
      claimedAt: new Date(),
      claimContactNote,
    })
    .where(and(eq(marketplacePost.id, id), eq(marketplacePost.status, 'OPEN')))
    .returning({ id: marketplacePost.id })
  if (claimed.length === 0) {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }

  revalidateMarketplace()
  return { success: true }
}

/**
 * The claimer changes their mind.
 *
 * Without this the only way out of a claim was to CLOSE it, which takes the
 * item off the board entirely — so one person's second thoughts destroyed the
 * offer for everybody. Releasing puts it back where it was.
 */
export async function releaseMarketplaceClaim(
  formData: FormData,
): Promise<MarketplaceActionResult> {
  const auth = await getPortalAuth()
  if (!auth) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }

  const id = String(formData.get('id') || '')
  const post = await db.query.marketplacePost.findFirst({ where: eq(marketplacePost.id, id) })
  if (!post || post.status !== 'CLAIMED') {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }
  // The poster may also release — a claimer who never turned up should not be
  // able to hold an item hostage indefinitely.
  const mayRelease = post.claimedById === auth.resident.id || post.postedById === auth.resident.id
  if (!mayRelease) {
    return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }

  await db
    .update(marketplacePost)
    .set({
      status: 'OPEN',
      claimedById: null,
      claimedAt: null,
      claimContactNote: null,
      // Back on the board with a fresh lifetime, so a post released on day 29
      // does not vanish the next morning.
      expiresAt: expiryFrom(new Date()),
    })
    .where(eq(marketplacePost.id, id))

  revalidateMarketplace()
  return { success: true }
}

/**
 * The hand-over happened. The poster confirms it; the claimer may too (the
 * item is in their hands). Only a CLAIMED post can be handed over.
 */
export async function closeMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const auth = await getPortalAuth()
  if (!auth) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }

  const id = String(formData.get('id') || '')
  const post = await db.query.marketplacePost.findFirst({ where: eq(marketplacePost.id, id) })
  if (!post) return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  const isOwner = post.postedById === auth.resident.id || post.claimedById === auth.resident.id
  if (!isOwner) return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }

  await db
    .update(marketplacePost)
    .set({ status: 'CLOSED', closedAt: new Date() })
    .where(eq(marketplacePost.id, id))

  revalidateMarketplace()
  return { success: true }
}

/**
 * "Still available?" — the poster says yes, and the post gets another full
 * lifetime. Poster only, OPEN only: a claimed post is mid-handover and does
 * not expire.
 */
export async function renewMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const auth = await getPortalAuth()
  if (!auth) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }

  const id = String(formData.get('id') || '')
  const post = await db.query.marketplacePost.findFirst({ where: eq(marketplacePost.id, id) })
  if (!post || post.status !== 'OPEN') return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  if (post.postedById !== auth.resident.id) {
    return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }

  await db
    .update(marketplacePost)
    .set({ expiresAt: expiryFrom(new Date()) })
    .where(eq(marketplacePost.id, id))

  revalidateMarketplace()
  return { success: true }
}

/** The handover fell through, or the thing came back. Poster only. */
export async function reopenMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const auth = await getPortalAuth()
  if (!auth) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }

  const id = String(formData.get('id') || '')
  const post = await db.query.marketplacePost.findFirst({ where: eq(marketplacePost.id, id) })
  if (!post || post.status === 'OPEN') {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }
  if (post.postedById !== auth.resident.id) {
    return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }

  await db
    .update(marketplacePost)
    .set({
      status: 'OPEN',
      claimedById: null,
      claimedAt: null,
      claimContactNote: null,
      closedAt: null,
      expiresAt: expiryFrom(new Date()),
    })
    .where(eq(marketplacePost.id, id))

  revalidateMarketplace()
  return { success: true }
}

/**
 * Withdraw a post entirely. Poster only, and only while nobody has claimed it.
 *
 * Deleting a post somebody has already answered would erase their side of an
 * arrangement without telling them, so a claimed post can only be closed.
 */
export async function deleteMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const auth = await getPortalAuth()
  if (!auth) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }

  const id = String(formData.get('id') || '')
  const post = await db.query.marketplacePost.findFirst({ where: eq(marketplacePost.id, id) })
  if (!post) return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  if (post.postedById !== auth.resident.id || post.status !== 'OPEN') {
    return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }

  await db.delete(marketplacePost).where(eq(marketplacePost.id, id))

  revalidateMarketplace()
  return { success: true }
}

/**
 * A resident flags a post for staff. Anyone who may see it, except its poster;
 * one report per person per post (a repeat press changes nothing). The post
 * stays up until staff decide — a single report must not be a takedown button.
 */
export async function reportMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const auth = await getPortalAuth()
  if (!auth) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }
  const viewer = await loadMarketplaceViewer(auth)

  const id = String(formData.get('id') || '')
  const reason = formData.get('reason')
  if (!id || !isReportReason(reason)) return { success: false, error: ERROR_MESSAGES.INVALID_INPUT }

  const post = (await db.query.marketplacePost.findFirst({
    where: eq(marketplacePost.id, id),
    with: POST_INCLUDE,
  })) as unknown as PostRow | undefined
  if (!post || post.postedById === viewer.residentId) {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }
  if (!residentCanSeePost(viewer, factsOf(post), new Date())) {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }

  await db
    .insert(marketplaceReport)
    .values({
      postId: id,
      reporterId: viewer.residentId,
      reason,
      note: text(formData, 'note', MARKETPLACE_TEXT_LIMITS.reportNote) || null,
    })
    .onConflictDoNothing()

  revalidateMarketplace()
  return { success: true }
}

/** Why a signed-in staff member (or nobody) may not moderate, or null if they may. */
function moderationRefusal(user: Awaited<ReturnType<typeof getCurrentUser>>): string | null {
  if (!user) return ERROR_MESSAGES.NOT_AUTHENTICATED
  if (!hasPermission(user, 'marketplace:moderate')) return ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS
  return null
}

/**
 * Staff hide a post, with a reason the poster is shown. Hiding answers every
 * open report on it, so the moderation queue empties as staff act.
 */
export async function hideMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const user = await getCurrentUser()
  const refusal = moderationRefusal(user)
  if (refusal || !user) return { success: false, error: refusal ?? undefined }

  const id = String(formData.get('id') || '')
  const reason = text(formData, 'reason', MARKETPLACE_TEXT_LIMITS.hiddenReason) || null
  if (!id) return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }

  const hidden = await db
    .update(marketplacePost)
    .set({ hiddenByStaff: true, hiddenReason: reason })
    .where(eq(marketplacePost.id, id))
    .returning({ id: marketplacePost.id })
  // Prisma's update threw when the id matched no row; keep that error path.
  if (hidden.length === 0) throw new Error(ERROR_MESSAGES.SAVE_ERROR)

  await resolveReports(id, user.id)
  revalidateMarketplace()
  return { success: true }
}

export async function unhideMarketplacePost(formData: FormData): Promise<MarketplaceActionResult> {
  const user = await getCurrentUser()
  const refusal = moderationRefusal(user)
  if (refusal || !user) return { success: false, error: refusal ?? undefined }

  const id = String(formData.get('id') || '')
  if (!id) return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }

  const unhidden = await db
    .update(marketplacePost)
    .set({ hiddenByStaff: false, hiddenReason: null })
    .where(eq(marketplacePost.id, id))
    .returning({ id: marketplacePost.id })
  // Prisma's update threw when the id matched no row; keep that error path.
  if (unhidden.length === 0) throw new Error(ERROR_MESSAGES.SAVE_ERROR)

  revalidateMarketplace()
  return { success: true }
}

/** Staff looked and the post is fine: answer the reports without hiding it. */
export async function dismissMarketplaceReports(
  formData: FormData,
): Promise<MarketplaceActionResult> {
  const user = await getCurrentUser()
  const refusal = moderationRefusal(user)
  if (refusal || !user) return { success: false, error: refusal ?? undefined }

  const id = String(formData.get('id') || '')
  if (!id) return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }

  await resolveReports(id, user.id)
  revalidateMarketplace()
  return { success: true }
}

async function resolveReports(postId: string, staffUserId: string) {
  await db
    .update(marketplaceReport)
    .set({ resolvedAt: new Date(), resolvedById: staffUserId })
    .where(and(eq(marketplaceReport.postId, postId), isNull(marketplaceReport.resolvedAt)))
}
