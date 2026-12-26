'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requirePermission } from '@/lib/auth'
import { logAudit } from '@/lib/audit'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { parseMessageDesk } from '@/lib/config/message-desks'
import { findMessageResident, settleThread } from '@/lib/messaging/queries'

/**
 * «Keine Antwort nötig»: a thread waits until somebody answers it, and a
 * «Danke!» needs no answer. Whatever the client writes next waits again.
 */
export async function settleMessageThread(
  formData: FormData,
): Promise<{ success: boolean; error?: string }> {
  const staff = await requirePermission('messages:desk')
  const residentId = String(formData.get('residentId') ?? '')
  const desk = parseMessageDesk(formData.get('desk'))
  if (!residentId || !desk || !(await findMessageResident(residentId, desk, staff))) {
    return { success: false, error: ERROR_MESSAGES.RESIDENT_NOT_FOUND }
  }
  await settleThread(residentId, desk)
  await logAudit({
    action: 'UPDATE',
    entity: 'MESSAGE',
    entityId: residentId,
    userId: staff.id,
    changes: { settled: true, desk },
  })
  revalidatePath('/messages')
  revalidatePath('/')
  redirect('/messages')
}
