import { NextRequest, NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { db, residentDocument, residentDocumentBlob } from '@/lib/db'
import { getPortalResident } from '@/lib/portal-auth'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { cvUploadProblem } from '@/lib/career/cv-upload'
import { clientMayDeleteDocument } from '@/lib/career/access'

/**
 * The client's own CV files: upload (POST) and remove (DELETE).
 *
 * Stored as a `ResidentDocument` of category CV with `uploadedByKind:
 * RESIDENT`, so staff with `documents:read` find it where they already look,
 * subject to the client's consent setting. Only PDF and Word — a photo of a
 * CV belongs in the profile, not here — under the same 5 MB cap as staff
 * uploads. Downloading goes through the existing documents route, which
 * already lets the client read their own file.
 *
 * Errors are short CODES, not sentences: the portal turns each into the
 * reader's language (`profile.career.cvError.*`).
 */

function fail(code: string, status: number) {
  return NextResponse.json({ success: false, code }, { status })
}

export async function POST(request: NextRequest) {
  const resident = await getPortalResident()
  if (!resident) return fail('signedOut', 401)

  const formData = await request.formData().catch(() => null)
  const file = formData?.get('file')
  if (!(file instanceof File)) return fail('missingFile', 400)

  const problem = cvUploadProblem({ size: file.size, type: file.type })
  if (problem) return fail(problem, 400)

  try {
    const bytes = Buffer.from(await file.arrayBuffer())
    const created = await db.transaction(async (tx) => {
      const [document] = await tx
        .insert(residentDocument)
        .values({
          residentId: resident.id,
          category: 'CV',
          title: file.name.slice(0, 200),
          fileName: file.name.slice(0, 200),
          mimeType: file.type,
          sizeBytes: file.size,
          uploadedByKind: 'RESIDENT',
        })
        .returning({ id: residentDocument.id })
      await tx.insert(residentDocumentBlob).values({ documentId: document.id, data: bytes })
      return document
    })

    await logAudit({
      action: 'CREATE',
      entity: 'RESIDENT',
      entityId: resident.id,
      changes: {
        type: 'DOCUMENT_UPLOAD',
        documentId: created.id,
        category: 'CV',
        sizeBytes: file.size,
        by: resident.code,
      },
    })
    return NextResponse.json({ success: true, data: { id: created.id } })
  } catch (error) {
    logger.errorWithCause('Failed to store client CV', error)
    return fail('saveFailed', 500)
  }
}

export async function DELETE(request: NextRequest) {
  const resident = await getPortalResident()
  if (!resident) return fail('signedOut', 401)

  const body = (await request.json().catch(() => null)) as { id?: unknown } | null
  const id = typeof body?.id === 'string' ? body.id : ''

  const document = id
    ? await db.query.residentDocument.findFirst({
        where: and(eq(residentDocument.id, id), eq(residentDocument.residentId, resident.id)),
        columns: { id: true, residentId: true, uploadedByKind: true },
      })
    : null
  // Someone else's file, or one staff filed, looks exactly like no file.
  if (!document || !clientMayDeleteDocument(document, resident.id)) return fail('notFound', 404)

  try {
    await db.delete(residentDocument).where(eq(residentDocument.id, document.id))
    await logAudit({
      action: 'DELETE',
      entity: 'RESIDENT',
      entityId: resident.id,
      changes: {
        type: 'DOCUMENT_DELETE',
        documentId: document.id,
        category: 'CV',
        by: resident.code,
      },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    logger.errorWithCause('Failed to delete client CV', error)
    return fail('saveFailed', 500)
  }
}
