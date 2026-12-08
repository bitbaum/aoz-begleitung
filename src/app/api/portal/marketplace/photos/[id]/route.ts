import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db, marketplacePhoto } from '@/lib/db'
import { getCurrentUser, hasPermission } from '@/lib/auth'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { inViewerWorld } from '@/lib/simulation/world'
import { residentCanSeePost, type VisiblePostFacts } from '@/lib/marketplace/visibility'
import { loadMarketplaceViewer } from '@/lib/marketplace/viewer'
import { getPortalAuth } from '@/lib/portal-auth'

type PhotoWithPost = {
  data: Buffer
  mimeType: string
  post: {
    postedById: string
    claimedById: string | null
    hiddenByStaff: boolean
    status: VisiblePostFacts['status']
    expiresAt: Date
    reach: VisiblePostFacts['reach']
    housingUnit: { id: string; buildingCode: string | null }
    postedBy: { isSimulated: boolean }
  }
}

/**
 * Serve one marketplace photo to whoever may see its post — the same
 * `residentCanSeePost` the board uses, so the gallery can never show what the
 * list hides. Staff with `marketplace:read` see every post of their own world,
 * hidden ones included (they moderate them). Everyone refused gets a 404, so
 * the route leaks neither the photo nor whether it exists.
 */
export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const notFound = () =>
    NextResponse.json({ success: false, error: ERROR_MESSAGES.INVALID_INPUT }, { status: 404 })

  try {
    const staff = await getCurrentUser()
    const portal = staff ? null : await getPortalAuth()
    const viewer = portal ? await loadMarketplaceViewer(portal) : null
    if (!staff && !viewer) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
        { status: 401 },
      )
    }

    const photo = (await db.query.marketplacePhoto.findFirst({
      where: eq(marketplacePhoto.id, id),
      columns: { data: true, mimeType: true },
      with: {
        post: {
          columns: {
            postedById: true,
            claimedById: true,
            hiddenByStaff: true,
            status: true,
            expiresAt: true,
            reach: true,
          },
          with: {
            housingUnit: { columns: { id: true, buildingCode: true } },
            postedBy: { columns: { isSimulated: true } },
          },
        },
      },
    })) as unknown as PhotoWithPost | undefined
    if (!photo) return notFound()

    const { post } = photo
    const allowed = staff
      ? hasPermission(staff, 'marketplace:read') &&
        inViewerWorld(staff, { isSimulated: post.postedBy.isSimulated })
      : residentCanSeePost(
          viewer!,
          {
            postedById: post.postedById,
            claimedById: post.claimedById,
            housingUnitId: post.housingUnit.id,
            buildingCode: post.housingUnit.buildingCode,
            isSimulated: post.postedBy.isSimulated,
            hiddenByStaff: post.hiddenByStaff,
            status: post.status,
            expiresAt: post.expiresAt,
            reach: post.reach,
          },
          new Date(),
        )
    if (!allowed) return notFound()

    return new NextResponse(new Uint8Array(photo.data), {
      headers: {
        'Content-Type': photo.mimeType,
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'inline',
        // A photo never changes under its id (new photo = new id). Private:
        // visibility depends on the reader, so no shared cache may hold it.
        'Cache-Control': 'private, max-age=86400',
      },
    })
  } catch (error) {
    logger.errorWithCause('Failed to serve marketplace photo', error)
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.SESSION_ERROR },
      { status: 500 },
    )
  }
}
