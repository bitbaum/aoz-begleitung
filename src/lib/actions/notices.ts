'use server'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { CLIENT_NOTICES } from '@/lib/config/client-notices'
import { clientNotice, db } from '@/lib/db'
import { getPortalResident } from '@/lib/portal-auth'

/** Open what a notice is about. Every line of the same kind leads there, so all are read. */
export async function openNotice(formData: FormData): Promise<void> {
  const me = await getPortalResident()
  if (!me) redirect('/login')
  const notice = await db.query.clientNotice.findFirst({
    where: and(
      eq(clientNotice.id, String(formData.get('id') ?? '')),
      eq(clientNotice.residentId, me.id),
    ),
    columns: { kind: true },
  })
  if (!notice) redirect('/portal')
  await db
    .update(clientNotice)
    .set({ seenAt: new Date() })
    .where(and(eq(clientNotice.residentId, me.id), eq(clientNotice.kind, notice.kind)))
  revalidatePath('/portal', 'layout')
  redirect(CLIENT_NOTICES[notice.kind].href)
}
