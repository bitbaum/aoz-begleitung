'use server'

/**
 * «Lebt / zieht zusammen mit» — recording and removing the link between two
 * residents. Staff with `residents:write` (it is a fact about the person, like
 * their profile). Both people must be of the acting user's world; a person of
 * the other world behaves like an unknown one.
 * @see lib/housing-ops/resident-links.ts
 */

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db, residentLink } from '@/lib/db'
import { requireStaffAuth } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { logAudit } from '@/lib/audit'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { RESIDENT_LINK_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { idSchema } from '@/lib/validation/schemas'
import { insertResidentLink, otherOf } from '@/lib/housing-ops/resident-links'
import { residentIdInWorld } from '@/lib/simulation/world'

export interface ResidentLinkState {
  ok?: boolean
  error?: string
}

const AddSchema = z.object({ residentId: idSchema, linkedResidentId: idSchema })

export async function addResidentLink(
  _previous: ResidentLinkState,
  formData: FormData,
): Promise<ResidentLinkState> {
  const user = await requireStaffAuth()
  if (!hasPermission(user, 'residents:write')) {
    return { error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }
  const parsed = AddSchema.safeParse({
    residentId: formData.get('residentId'),
    linkedResidentId: formData.get('linkedResidentId'),
  })
  if (!parsed.success) return { error: L.errors.invalid }

  const result = await insertResidentLink(user, {
    a: parsed.data.residentId,
    b: parsed.data.linkedResidentId,
    kind: formData.get('kind'),
    createdById: user.id,
  })
  if (!result.ok) return { error: L.errors[result.error] }

  await logAudit({
    action: 'CREATE',
    entity: 'RESIDENT',
    entityId: parsed.data.residentId,
    userId: user.id,
    changes: {
      residentLink: result.id,
      linkedResidentId: parsed.data.linkedResidentId,
      kind: formData.get('kind'),
    },
    reason: 'Lebt / zieht zusammen mit',
  })
  revalidatePath(`/residents/${parsed.data.residentId}`)
  revalidatePath(`/residents/${parsed.data.linkedResidentId}`)
  revalidatePath('/matching')
  return { ok: true }
}

const RemoveSchema = z.object({ linkId: idSchema, residentId: idSchema })

export async function removeResidentLink(
  _previous: ResidentLinkState,
  formData: FormData,
): Promise<ResidentLinkState> {
  const user = await requireStaffAuth()
  if (!hasPermission(user, 'residents:write')) {
    return { error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }
  const parsed = RemoveSchema.safeParse({
    linkId: formData.get('linkId'),
    residentId: formData.get('residentId'),
  })
  if (!parsed.success) return { error: L.errors.invalid }

  // Only a link whose both people are of the acting user's world.
  const [removed] = await db
    .delete(residentLink)
    .where(
      and(
        eq(residentLink.id, parsed.data.linkId),
        residentIdInWorld(user, residentLink.residentId),
        residentIdInWorld(user, residentLink.linkedResidentId),
      ),
    )
    .returning({
      id: residentLink.id,
      residentId: residentLink.residentId,
      linkedResidentId: residentLink.linkedResidentId,
    })
  if (!removed) return { error: L.errors.world }

  await logAudit({
    action: 'DELETE',
    entity: 'RESIDENT',
    entityId: parsed.data.residentId,
    userId: user.id,
    changes: {
      residentLink: removed.id,
      linkedResidentId: otherOf(removed, parsed.data.residentId),
    },
    reason: 'Lebt / zieht zusammen mit',
  })
  revalidatePath(`/residents/${removed.residentId}`)
  revalidatePath(`/residents/${removed.linkedResidentId}`)
  revalidatePath('/matching')
  return { ok: true }
}
