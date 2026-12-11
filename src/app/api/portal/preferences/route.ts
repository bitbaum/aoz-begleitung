import { db, resident as residentTable } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { logAudit } from '@/lib/audit'
import {
  portalPreferencesSchema,
  validateFormData,
  ValidationError,
} from '@/lib/validation/schemas'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { getResidentCookie } from '@/lib/portal-auth'

export async function POST(request: NextRequest) {
  const residentCode = await getResidentCookie()

  if (!residentCode) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
  })

  if (!resident) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.RESIDENT_NOT_FOUND },
      { status: 404 },
    )
  }

  let data: ReturnType<typeof validateFormData<typeof portalPreferencesSchema>>
  try {
    const formData = await request.formData()
    data = validateFormData(portalPreferencesSchema, formData)
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 })
    }
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }

  const patch = preferencesPatch(resident, data)
  const fields = Object.keys(patch)
  // Nothing new: a form saved as it was opened stores nothing — in particular
  // no «Noch nicht bekannt» fact becomes an answer nobody gave.
  if (fields.length === 0) return NextResponse.json({ success: true })

  try {
    await db
      .update(residentTable)
      .set({ ...patch, preferencesCompletedAt: new Date() })
      .where(eq(residentTable.id, resident.id))

    await logAudit({
      action: 'UPDATE',
      entity: 'RESIDENT',
      entityId: resident.id,
      changes: { updatedBy: 'portal', fields },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    logger.errorWithCause('Failed to update portal preferences', error)
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.PREFERENCES_SAVE_ERROR },
      { status: 500 },
    )
  }
}

type PreferencesData = ReturnType<typeof validateFormData<typeof portalPreferencesSchema>>
type StoredPreferences = Partial<
  Pick<typeof residentTable.$inferSelect, PreferenceField | 'roommatePreferences'>
>

const PREFERENCE_FIELDS = [
  'sleepSchedule',
  'noiseTolerance',
  'cleanlinessPractice',
  'cleanlinessExpectation',
  'chaosTolerance',
  'socialStyle',
  'privacyNeed',
  'smokingStatus',
  'petTolerance',
  'sharedBathroom',
  'sharedKitchen',
  'languages',
  'dietaryNeeds',
] as const
type PreferenceField = (typeof PREFERENCE_FIELDS)[number]

/** Lists compare as sets: the form ticks codes lower-cased, older rows may not be. */
const canonical = (v: unknown) =>
  JSON.stringify(Array.isArray(v) ? v.map((x) => String(x).toLowerCase()).sort() : (v ?? null))
const sameValue = (a: unknown, b: unknown) => canonical(a) === canonical(b)

/**
 * Only the facts the person actually changed. An empty list where nothing was
 * ever recorded stays unknown (null), not "none".
 */
function preferencesPatch(stored: StoredPreferences, data: PreferencesData) {
  const patch: Record<string, unknown> = {}
  for (const field of PREFERENCE_FIELDS) {
    let next: unknown = data[field]
    if (Array.isArray(next) && next.length === 0 && stored[field] == null) next = null
    if (!sameValue(stored[field], next)) patch[field] = next
  }

  // Roommate wishes are written from two fields the form does not pre-fill,
  // so both blank means "no new wish" — keep what is stored. (Stored in its
  // own column, NOT notes.)
  const roommatePrefsText =
    [
      data.preferredAgeRange ? `Altersgruppe: ${data.preferredAgeRange}` : null,
      data.additionalPreferences || null,
    ]
      .filter(Boolean)
      .join('. ') || null
  if (roommatePrefsText && roommatePrefsText !== stored.roommatePreferences) {
    patch.roommatePreferences = roommatePrefsText
  }
  return patch as Partial<typeof residentTable.$inferInsert>
}
