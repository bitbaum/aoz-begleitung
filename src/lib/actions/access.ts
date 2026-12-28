'use server'

import { renderMail } from '@bitbaum/mail-kit'
import { and, eq, inArray } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { logAudit } from '@/lib/audit'
import { requirePermission } from '@/lib/auth'
import { claimPath, issueResidentClaimInvite, withoutAccess } from '@/lib/auth/claim-invites'
import { residentScopeFilter } from '@/lib/auth/site-access'
import { getAppUrl } from '@/lib/config/app-url'
import { accountIdentity, db, resident, sharedAuthUser } from '@/lib/db'
import { sendEmail } from '@/lib/email/service'
import { createTranslator, LOCALES } from '@/lib/i18n'
import { mailBrand } from '@/lib/notifications/deliver'
import { reminderLocale } from '@/lib/notifications/expiry-reminders'
import { residentWorldFilter } from '@/lib/simulation/world'
import { residentName } from '@/lib/utils/resident-name'

/** What one sheet of paper says, in the language of the person it is for. */
export interface AccessSheet {
  id: string
  name: string
  url: string
  lang: string
  dir: 'ltr' | 'rtl'
  welcome: string
  body: string
  scan: string
  hint: string
  validUntil: string
  personal: string
}

export interface HandedOut {
  sheets: AccessSheet[]
  mailed: number
  failed: number
}

const AT_ONCE = 100

/**
 * A personal link for each of these people: by mail to those with an address,
 * the rest (or everybody, on request) as a sheet to print and hand over. An
 * earlier unused link of the same person stops working.
 */
export async function handOutAccess(ids: string[], allOnPaper: boolean): Promise<HandedOut> {
  const viewer = await requirePermission('residents:write')
  const people = await db
    .select({
      id: resident.id,
      code: resident.code,
      displayName: resident.displayName,
      languages: resident.languages,
      email: sharedAuthUser.email,
    })
    .from(resident)
    .leftJoin(accountIdentity, eq(accountIdentity.residentId, resident.id))
    .leftJoin(sharedAuthUser, eq(sharedAuthUser.id, accountIdentity.sharedUserId))
    .where(
      and(
        inArray(resident.id, ids.map(String).slice(0, AT_ONCE)),
        residentWorldFilter(viewer),
        residentScopeFilter(viewer) ?? undefined,
        withoutAccess(),
      ),
    )
    .orderBy(resident.displayName)

  const out: HandedOut = { sheets: [], mailed: 0, failed: 0 }
  for (const person of people) {
    // An invented person has nobody to sign in: the demo shows the sheet, and its code opens nothing.
    const issued = viewer.isSimulated
      ? ({ ok: true, token: 'demo', expiresAt: new Date() } as const)
      : await issueResidentClaimInvite(person.id, viewer.id)
    if (!issued.ok) {
      out.failed++
      continue
    }
    const url = `${getAppUrl()}${claimPath(issued.token)}`
    const locale = reminderLocale(person.languages)
    const t = createTranslator(locale)
    const { intlTag: lang, dir } = LOCALES[locale]
    const address = person.email?.endsWith('.invalid') ? null : person.email

    if (address && !allOnPaper && !viewer.isSimulated) {
      const mail = renderMail(mailBrand(), {
        lang,
        dir,
        preheader: t('access.mail.subject'),
        heading: t('access.mail.subject'),
        blocks: [
          { type: 'paragraph', text: t('access.mail.body') },
          { type: 'button', label: t('access.mail.action'), url },
        ],
        footer: { reason: t('access.mail.reason'), unsubscribe: null },
      })
      if (await sendEmail([address], t('access.mail.subject'), mail.html, { text: mail.text }))
        out.mailed++
      else out.failed++
    } else {
      out.sheets.push({
        id: person.id,
        name: residentName(person),
        url,
        lang,
        dir,
        welcome: t('claim.welcome'),
        body: t('access.mail.body'),
        scan: t('access.sheet.scan'),
        hint: t('claim.openHereHint'),
        validUntil: `${t('access.sheet.validUntil')} ${issued.expiresAt.toLocaleDateString(lang)}`,
        personal: t('access.mail.reason'),
      })
    }
    if (!viewer.isSimulated)
      await logAudit({
        action: 'UPDATE',
        entity: 'RESIDENT',
        entityId: person.id,
        userId: viewer.id,
        reason: 'Übernahme-Link erstellt',
      })
  }
  revalidatePath('/residents/access')
  return out
}
