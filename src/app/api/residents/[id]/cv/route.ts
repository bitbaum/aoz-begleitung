import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { getPortalResident } from '@/lib/portal-auth'
import { isStaffRole } from '@/lib/auth/role-policy'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { safeDownloadName } from '@/lib/config/documents'
import { isCvFormat, isCvLanguage } from '@/lib/config/career'
import { staffCareerAccess } from '@/lib/career/access'
import { loadCareerConsent } from '@/lib/career/data'
import { generateCv } from '@/lib/career/cv'
import { residentInWorld } from '@/lib/simulation/world'

/**
 * GET /api/residents/:id/cv?format=pdf|docx&lang=de|en|fr
 *
 * Generates the client's CV from their career profile and streams it.
 * Nothing is stored: the profile is the source, and a file kept here would
 * be a second copy that drifts from it.
 *
 * Two readers, like the documents route next door, and no third:
 *  - the client the CV is about;
 *  - staff holding `documents:read`, and only while the client's consent
 *    setting allows it (`staffCareerAccess`).
 * Everyone else gets a 404 — the route says neither "no" nor "it exists".
 * Not listed in STAFF_ROUTES or RESIDENT_ROUTES for the same reason as the
 * documents route: those lists gate one audience, this path has two.
 */
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const staff = await getCurrentUser()
  const resident = staff ? null : await getPortalResident()

  if (!staff && !resident) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }

  const notFound = NextResponse.json(
    { success: false, error: ERROR_MESSAGES.RESIDENT_NOT_FOUND },
    { status: 404 },
  )

  const format = request.nextUrl.searchParams.get('format') ?? 'pdf'
  const language = request.nextUrl.searchParams.get('lang') ?? 'de'
  if (!isCvFormat(format) || !isCvLanguage(language)) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }

  try {
    if (staff) {
      if (!isStaffRole(staff.role)) return notFound
      // Another world's client does not exist for this viewer.
      if (!(await residentInWorld(staff, id))) return notFound
      const access = staffCareerAccess(staff, await loadCareerConsent(id))
      if (!access.cvFiles) return notFound
    } else if (resident!.id !== id) {
      return notFound
    }

    const cv = await generateCv(id, format, language)
    if (!cv) return notFound

    return new NextResponse(new Uint8Array(cv.bytes), {
      headers: {
        'Content-Type': cv.mimeType,
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `attachment; filename="${safeDownloadName(cv.fileName)}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    logger.errorWithCause('Failed to generate CV', error)
    return NextResponse.json({ success: false, error: ERROR_MESSAGES.SAVE_ERROR }, { status: 500 })
  }
}
