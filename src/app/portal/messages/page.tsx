import type { Metadata } from 'next'
import { getRequestTranslator } from '@/lib/i18n/request'
import { redirect } from 'next/navigation'
import { db, resident as residentTable } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { requireResidentCookie } from '@/lib/portal-auth'
import { ClientChat } from '@/components/portal/ClientChat'
import { openAsClient } from '@/lib/messaging/queries'
import { createTranslator, resolveLocale, LOCALE_COOKIE } from '@/lib/i18n'
import { cookies, headers } from 'next/headers'
import { hasPermission, NARROWEST_CAPABILITIES } from '@/lib/auth/role-policy'
import { CARE_DOMAIN_STAFF_ROLE } from '@/lib/config/care'
import { allHelpers } from '@/lib/config/who-helps'
import { loadMyHelpers } from '@/lib/portal/who-helps'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.messages') }
}
export const dynamic = 'force-dynamic'

/**
 * A resident's conversation with the staff team.
 *
 * Every other channel in this product is one-directional and typed — a report
 * goes to a desk, a transfer request comes back approved or denied, a proposal
 * gets voted on. None of them answer "can I ask you something?", and the
 * absence showed up as questions filed as MAINTENANCE reports, because that was
 * the only box on offer.
 */
export default async function PortalMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ an?: string | string[] }>
}) {
  const residentCode = await requireResidentCookie('/portal')

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    columns: { id: true },
  })
  if (!resident) redirect('/portal?error=account_not_found')

  const cookieStore = await cookies()
  const locale = resolveLocale({
    cookieValue: cookieStore.get(LOCALE_COOKIE)?.value,
    acceptLanguage: (await headers()).get('accept-language'),
  })
  const t = createTranslator(locale)
  // Opening the page is reading it. A badge that stays lit after someone has
  // plainly read the messages teaches them to ignore badges.
  const conversation = await openAsClient(resident.id, {
    you: t('messages.you'),
    team: t('messages.staff'),
  })

  // «Schreiben» from a «Wer hilft» card: address the message to that person.
  // Only someone on the reader's own team resolves; any other id is ignored,
  // so the parameter cannot be used to learn a staff member's name.
  const { an } = await searchParams
  const toId = typeof an === 'string' ? an : undefined
  const helpers = toId ? await loadMyHelpers() : null
  const addressee =
    toId && helpers ? allHelpers(helpers).find((h) => h.staffId === toId) : undefined
  // Whoever does not read this inbox gets the message from those who do.
  const readsItself =
    !addressee ||
    addressee.roles.some(
      (role) =>
        role !== 'PROPERTY' &&
        hasPermission(
          { ...NARROWEST_CAPABILITIES, role: CARE_DOMAIN_STAFF_ROLE[role] },
          'messages:read',
        ),
    )
  const initialBody = addressee ? `${t('whoHelps.to')} ${addressee.name}: ` : ''

  return (
    <>
      <h1 className="sr-only">{t('messages.title')}</h1>
      <ClientChat
        conversation={conversation}
        initialDraft={initialBody}
        notice={
          addressee && !readsItself
            ? t('whoHelps.readBy').replace('{name}', addressee.name)
            : undefined
        }
      />
    </>
  )
}
