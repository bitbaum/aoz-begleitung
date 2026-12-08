import { DOCUMENT_MAX_BYTES, DOCUMENT_MIME_TYPES } from '@/lib/config/documents'

/**
 * What a client may upload as their CV: PDF or Word, within the documents cap.
 * A subset of the staff allowlist (`DOCUMENT_MIME_TYPES`) — derived from it,
 * so a type removed there can never stay allowed here.
 */
export const CLIENT_CV_MIME_TYPES: readonly string[] = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].filter((type) => Object.prototype.hasOwnProperty.call(DOCUMENT_MIME_TYPES, type))

/** `accept` for the file input — a hint to the browser; the server checks again. */
export const CLIENT_CV_ACCEPT = CLIENT_CV_MIME_TYPES.join(',')

export function isClientCvMimeType(type: string): boolean {
  return CLIENT_CV_MIME_TYPES.includes(type)
}

export type CvUploadProblem = 'missingFile' | 'tooLarge' | 'wrongType'

/** Why an upload is refused, or null. The portal translates the code. */
export function cvUploadProblem(file: { size: number; type: string }): CvUploadProblem | null {
  if (file.size === 0) return 'missingFile'
  if (file.size > DOCUMENT_MAX_BYTES) return 'tooLarge'
  if (!isClientCvMimeType(file.type)) return 'wrongType'
  return null
}
