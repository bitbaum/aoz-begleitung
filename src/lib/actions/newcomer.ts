'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getOwnAccount } from '@/lib/auth/shared/session'
import { ensureOwnClientSide } from '@/lib/auth/shared/own-client'
import { openWithLink } from '@/lib/auth/shared/phone-session'
import { takeOverWithLink } from '@/lib/auth/shared/take-over'
import { getRequestTranslator } from '@/lib/i18n/request'
import { logger } from '@/lib/logger'

type Answer = { success: boolean; error?: string }

/** Somebody who just registered opens their own area as a client. */
export async function startAsClient(formData: FormData): Promise<Answer> {
  const { t } = await getRequestTranslator()
  const own = await getOwnAccount()
  if (!own) redirect('/login')
  const name = z.string().trim().min(2).max(100).safeParse(formData.get('name'))
  if (!name.success) return { success: false, error: t('start.nameMissing') }
  try {
    await ensureOwnClientSide(own.sharedUserId, name.data)
  } catch (error) {
    logger.errorWithCause('Opening an own client side failed', error)
    return { success: false, error: t('start.failed') }
  }
  revalidatePath('/', 'layout')
  redirect('/portal')
}

/** The holder of a personal link takes the access it names onto the account they are signed in to. */
export async function takeOverAccess(token: string): Promise<Answer> {
  const { t } = await getRequestTranslator()
  const own = await getOwnAccount()
  if (!own) redirect('/login')
  const taken = await takeOverWithLink(String(token), own.sharedUserId)
  if (!taken.ok) return { success: false, error: t(`start.link.${taken.reason}`) }
  revalidatePath('/', 'layout')
  redirect(taken.side === 'staff' ? '/' : '/portal')
}

/** Somebody without an e-mail address: the personal link signs in the phone it is opened on. */
export async function openOnThisDevice(token: string): Promise<Answer> {
  const { t } = await getRequestTranslator()
  if (!(await openWithLink(String(token))))
    return { success: false, error: t('start.link.invalid') }
  revalidatePath('/', 'layout')
  redirect('/portal')
}
