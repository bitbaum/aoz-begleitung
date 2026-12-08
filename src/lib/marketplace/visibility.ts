/**
 * Who may see a marketplace post — one pure rule for the board, the photo
 * route and the tests, so the gallery can never show what the list hides.
 *
 * In order:
 *   1. World. A real resident never sees a simulated post and a simulated
 *      persona never sees a real one (`lib/simulation/world.ts`).
 *   2. The poster and the claimer always see it (their own arrangement),
 *      even when staff hid it — the poster is told why.
 *   3. Hidden by staff: nobody else.
 *   4. The poster's own flat sees the post in every state — claimed, closed,
 *      expired — because that is the household's own record.
 *   5. Everyone else sees only what they can act on: OPEN and not expired.
 *   6. Reach, chosen by the poster: their flat, their building
 *      (HousingUnit.buildingCode), or the whole organisation.
 */
import type { MarketplacePostStatus, MarketplaceReach } from '@/lib/db'
import { isExpired } from '@/lib/config/marketplace'

export interface MarketplaceViewer {
  residentId: string
  housingUnitId: string
  buildingCode: string | null
  isSimulated: boolean
}

export interface VisiblePostFacts {
  postedById: string
  claimedById: string | null
  housingUnitId: string
  buildingCode: string | null
  /** The poster's world (Resident.isSimulated). */
  isSimulated: boolean
  hiddenByStaff: boolean
  status: MarketplacePostStatus
  expiresAt: Date
  reach: MarketplaceReach
}

/** Same flat, or both flats carry the same non-empty building code. */
export function withinReach(viewer: MarketplaceViewer, post: VisiblePostFacts): boolean {
  if (post.reach === 'ORGANISATION') return true
  if (viewer.housingUnitId === post.housingUnitId) return true
  if (post.reach === 'UNIT') return false
  const mine = viewer.buildingCode?.trim()
  return !!mine && mine === post.buildingCode?.trim()
}

export function residentCanSeePost(
  viewer: MarketplaceViewer,
  post: VisiblePostFacts,
  now: Date,
): boolean {
  if (post.isSimulated !== viewer.isSimulated) return false
  if (post.postedById === viewer.residentId || post.claimedById === viewer.residentId) return true
  if (post.hiddenByStaff) return false
  if (post.housingUnitId === viewer.housingUnitId) return true
  if (post.status !== 'OPEN' || isExpired(post, now)) return false
  return withinReach(viewer, post)
}
