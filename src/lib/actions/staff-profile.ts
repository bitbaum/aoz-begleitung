'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { logAudit } from '@/lib/audit'
import { getCurrentUser } from '@/lib/auth'
import { db, user } from '@/lib/db'
import { logger } from '@/lib/logger'
import { STAFF_PROFILE_LABELS as L } from '@/lib/constants/labels/staff-profile'

export interface StaffProfileFormState {
  ok?: boolean
  error?: string
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null))

const staffProfileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  bio: optionalText(600),
  reachability: optionalText(200),
  /** Comma-separated as typed; stored as a list, empty entries dropped. */
  languages: z
    .string()
    .max(300)
    .transform((value) =>
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 12),
    ),
})

/**
 * A staff member's own profile, as clients see it on «Mein Team»: a few words,
 * languages, when to reach them. Only ever the signed-in person's own row —
 * and never while borrowing a colleague's view, because writing someone
 * else's self-description in their name is exactly what a borrowed view must
 * not allow.
 */
export async function saveStaffProfile(
  _prev: StaffProfileFormState,
  formData: FormData,
): Promise<StaffProfileFormState> {
  const me = await getCurrentUser()
  if (!me) return { ok: false, error: L.errors.signedOut }
  if (me.impersonatorId) return { ok: false, error: L.errors.borrowedView }

  const parsed = staffProfileSchema.safeParse({
    name: formData.get('name')?.toString() ?? '',
    bio: formData.get('bio')?.toString() ?? '',
    reachability: formData.get('reachability')?.toString() ?? '',
    languages: formData.get('languages')?.toString() ?? '',
  })
  if (!parsed.success) {
    const name = parsed.error.issues.some((issue) => issue.path[0] === 'name')
    return { ok: false, error: name ? L.errors.name : L.errors.tooLong }
  }

  try {
    await db.update(user).set(parsed.data).where(eq(user.id, me.id))
  } catch (error) {
    logger.errorWithCause('Saving staff profile failed', error, { userId: me.id })
    return { ok: false, error: L.errors.saveFailed }
  }
  await logAudit({
    action: 'UPDATE',
    entity: 'STAFF_USER',
    entityId: me.id,
    userId: me.id,
    reason: L.audit,
  })
  revalidatePath('/konto')
  revalidatePath('/portal/team')
  return { ok: true }
}
