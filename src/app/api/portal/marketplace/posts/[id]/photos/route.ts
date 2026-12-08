import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db, marketplacePhoto, marketplacePost } from '@/lib/db'
import { getPortalAuth } from '@/lib/portal-auth'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { checkPhotoBatch } from '@/lib/marketplace/photos'

/**
 * Attach up to three photos to one's own post (multipart, field `photo`,
 * repeated). A route rather than part of the create action: three images can
 * exceed the server-action body limit, a route handler has none.
 *
 * Each file is size-checked and its type SNIFFED from its bytes
 * (`checkPhotoBatch`); the claimed `file.type` is ignored. Poster only, and
 * not on a closed post.
 */
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const auth = await getPortalAuth()
  if (!auth) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }

  try {
    // db.query's relation typing collapses for this schema; the runtime shape is this.
    const post = (await db.query.marketplacePost.findFirst({
      where: eq(marketplacePost.id, id),
      columns: { id: true, postedById: true, status: true },
      with: { photos: { columns: { position: true } } },
    })) as { postedById: string; status: string; photos: { position: number }[] } | undefined
    if (!post || post.postedById !== auth.resident.id || post.status === 'CLOSED') {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS },
        { status: 403 },
      )
    }

    const formData = await request.formData().catch(() => null)
    const files = (formData?.getAll('photo') ?? []).filter(
      (entry): entry is File => entry instanceof Blob,
    )
    const bytes = await Promise.all(
      files.map(async (file) => new Uint8Array(await file.arrayBuffer())),
    )
    const verdict = checkPhotoBatch(
      bytes,
      post.photos.map((photo) => photo.position),
    )
    if (!verdict.ok) {
      const error =
        verdict.reason === 'TOO_LARGE'
          ? ERROR_MESSAGES.PHOTO_TOO_LARGE
          : verdict.reason === 'TYPE_INVALID'
            ? ERROR_MESSAGES.PHOTO_TYPE_INVALID
            : ERROR_MESSAGES.INVALID_INPUT
      return NextResponse.json({ success: false, error }, { status: 400 })
    }

    await db
      .insert(marketplacePhoto)
      .values(verdict.photos.map((photo) => ({ postId: id, ...photo })))

    revalidatePath('/portal/marketplace')
    revalidatePath('/marketplace')
    return NextResponse.json({ success: true })
  } catch (error) {
    logger.errorWithCause('Failed to upload marketplace photo', error)
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.PHOTO_UPLOAD_ERROR },
      { status: 500 },
    )
  }
}
