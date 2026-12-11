import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { MessageSquare } from 'lucide-react'
import { db, user as userTable } from '@/lib/db'
import { getRequestTranslator } from '@/lib/i18n/request'
import { requireResidentCookie } from '@/lib/portal-auth'
import { allHelpers } from '@/lib/config/who-helps'
import { loadMyHelpers } from '@/lib/portal/who-helps'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { HELPER_ROLE_LABEL_KEYS, messageToHref } from '@/components/portal/PortalWhoHelps'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.team') }
}

/**
 * A person on my team, as they describe themselves (their own /konto): what
 * they help with, the languages they speak, when to reach them. Only someone
 * who IS on the reader's team opens — any other staff id is a 404, so the
 * page cannot be used to look up colleagues.
 */
export default async function PortalStaffProfilePage({
  params,
}: {
  params: Promise<{ staffId: string }>
}) {
  await requireResidentCookie('/login')
  const { staffId } = await params
  const { t } = await getRequestTranslator()

  const helpers = await loadMyHelpers()
  const helper = helpers ? allHelpers(helpers).find((h) => h.staffId === staffId) : undefined
  if (!helper) notFound()

  const profile = await db.query.user.findFirst({
    where: eq(userTable.id, helper.staffId),
    columns: { bio: true, languages: true, reachability: true },
  })

  return (
    <PageShell>
      <PageHeader
        title={helper.name}
        description={helper.roles.map((role) => t(HELPER_ROLE_LABEL_KEYS[role])).join(' · ')}
        backHref="/portal/team"
        backLabel={t('nav.team')}
        actions={
          <Link
            href={messageToHref(helper.staffId)}
            className="btn-primary min-h-[44px] inline-flex items-center gap-2"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            {t('whoHelps.write')}
          </Link>
        }
      />

      <dl className="card space-y-4">
        <div>
          <dt className="eyebrow">{t('staffProfile.about')}</dt>
          <dd className="mt-1 whitespace-pre-line text-ui-text">
            {profile?.bio || t('staffProfile.noBio')}
          </dd>
        </div>
        {profile?.languages.length ? (
          <div>
            <dt className="eyebrow">{t('staffProfile.languages')}</dt>
            <dd className="mt-1 text-ui-text">{profile.languages.join(' · ')}</dd>
          </div>
        ) : null}
        {profile?.reachability ? (
          <div>
            <dt className="eyebrow">{t('staffProfile.reachability')}</dt>
            <dd className="mt-1 text-ui-text">{profile.reachability}</dd>
          </div>
        ) : null}
      </dl>
    </PageShell>
  )
}
