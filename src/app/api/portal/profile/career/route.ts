import { NextRequest, NextResponse } from 'next/server'
import { getPortalResident } from '@/lib/portal-auth'
import { CareerProfileInputSchema } from '@/lib/config/career'
import { saveCareerProfile } from '@/lib/career/data'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'

/**
 * PUT /api/portal/profile/career — the client saves their whole career profile.
 *
 * Only the client writes it; there is no staff route. Placement-independent,
 * like name and photo: a career belongs to the person, not to a flat.
 * Errors are codes the portal translates (`profile.career.error.*`).
 */
export async function PUT(request: NextRequest) {
  const resident = await getPortalResident()
  if (!resident) {
    return NextResponse.json({ success: false, code: 'signedOut' }, { status: 401 })
  }

  const parsed = CareerProfileInputSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        code: 'invalid',
        // Paths only ("experience.0.from"), so the form can point at the field.
        fields: parsed.error.issues.map((issue) => issue.path.join('.')),
      },
      { status: 400 },
    )
  }

  try {
    await saveCareerProfile(resident.id, parsed.data)
    await logAudit({
      action: 'UPDATE',
      entity: 'RESIDENT_PROFILE',
      entityId: resident.id,
      // Which settings changed matters for consent; the career contents never
      // go in the audit log.
      changes: {
        type: 'CAREER_PROFILE',
        shareWithCoaches: parsed.data.shareWithCoaches,
        shareWithHousemates: parsed.data.shareWithHousemates,
        supportLevel: parsed.data.supportLevel,
        by: resident.code,
      },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    logger.errorWithCause('Failed to save career profile', error)
    return NextResponse.json({ success: false, code: 'saveFailed' }, { status: 500 })
  }
}
