/**
 * Marketplace photos: how many, how big, and what they really are.
 *
 * The browser's `file.type` is whatever the client says it is, so the server
 * reads the first bytes and decides for itself (JPEG, PNG, WebP — the
 * profile-photo set). The stored MIME type is the sniffed one, never the
 * claimed one, and it is what the photo route sends back.
 */
import type { AllowedPhotoMimeType } from '@/lib/config/profile'
import { MARKETPLACE_PHOTO_LIMITS } from '@/lib/config/marketplace'

export { MARKETPLACE_PHOTO_LIMITS }

/** The real type of an image from its magic bytes, or null if it is none we accept. */
export function sniffImageType(bytes: Uint8Array): AllowedPhotoMimeType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.length >= png.length && png.every((value, index) => bytes[index] === value)) {
    return 'image/png'
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to))
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return 'image/webp'
  }
  return null
}

export type PhotoBatchVerdict =
  | { ok: true; photos: { data: Buffer; mimeType: AllowedPhotoMimeType; position: number }[] }
  | { ok: false; reason: 'TOO_MANY' | 'TOO_LARGE' | 'TYPE_INVALID' | 'EMPTY' }

/**
 * Check a batch of uploaded images against what the post already has.
 * Positions continue after the existing ones, so the gallery keeps its order
 * and the unique (postId, position) index refuses a racing fourth photo.
 */
export function checkPhotoBatch(
  files: readonly Uint8Array[],
  existingPositions: readonly number[],
): PhotoBatchVerdict {
  if (files.length === 0) return { ok: false, reason: 'EMPTY' }
  if (existingPositions.length + files.length > MARKETPLACE_PHOTO_LIMITS.maxPhotos) {
    return { ok: false, reason: 'TOO_MANY' }
  }
  const free = Array.from(
    { length: MARKETPLACE_PHOTO_LIMITS.maxPhotos },
    (_, index) => index,
  ).filter((position) => !existingPositions.includes(position))
  const photos: { data: Buffer; mimeType: AllowedPhotoMimeType; position: number }[] = []
  for (const [index, bytes] of files.entries()) {
    if (bytes.length === 0) return { ok: false, reason: 'EMPTY' }
    if (bytes.length > MARKETPLACE_PHOTO_LIMITS.maxBytes) return { ok: false, reason: 'TOO_LARGE' }
    const mimeType = sniffImageType(bytes)
    if (!mimeType) return { ok: false, reason: 'TYPE_INVALID' }
    photos.push({ data: Buffer.from(bytes), mimeType, position: free[index] })
  }
  return { ok: true, photos }
}
