import type { Metadata } from 'next'
import Link from 'next/link'
import { getRequestTranslator } from '@/lib/i18n/request'
import { getActiveUnitMembers, getPortalAuth, requireResidentCookie } from '@/lib/portal-auth'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { PortalHousemateList } from '@/components/portal/PortalHousemateList'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.roommates') }
}
export const dynamic = 'force-dynamic'

/**
 * The people I live with. It was a redirect: the old page held generic tips
 * and no profiles. Now each name opens that person's profile, as far as they
 * share it (`/portal/roommates/[id]`). A placed client lives in one flat, so
 * the list is their own household and nothing else — the same world by
 * construction.
 */
export default async function PortalRoommatesPage() {
  await requireResidentCookie('/login')
  const { t } = await getRequestTranslator()
  const auth = await getPortalAuth()

  if (!auth) {
    return (
      <PageShell>
        <PageHeader title={t('nav.roommates')} />
        <EmptyState
          title={t('placement.none')}
          action={
            <Link
              href="/portal/housing"
              className="btn-outline min-h-[44px] inline-flex items-center"
            >
              {t('nav.housing')}
            </Link>
          }
        />
      </PageShell>
    )
  }

  const members = await getActiveUnitMembers(auth.placement.housingUnitId)
  const others = members.filter((member) => member.id !== auth.resident.id)

  return (
    <PageShell>
      <PageHeader title={t('nav.roommates')} description={t('roommates.intro')} />
      {others.length === 0 ? (
        <EmptyState title={t('roommates.empty')} />
      ) : (
        <div className="card">
          <PortalHousemateList
            members={others}
            viewerId={auth.resident.id}
            youLabel={t('apartment.you')}
          />
        </div>
      )}
    </PageShell>
  )
}
