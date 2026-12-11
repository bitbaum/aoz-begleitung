import type { Metadata } from 'next'
import Link from 'next/link'
import { eq } from 'drizzle-orm'
import { db, housingUnit as housingUnitTable, placement as placementTable } from '@/lib/db'
import { getRequestTranslator } from '@/lib/i18n/request'
import { getActiveUnitMembers, getPortalAuth, requireResidentCookie } from '@/lib/portal-auth'
import { BRAND } from '@/lib/config/brand'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { PortalHousingCard } from '@/components/portal/PortalHousingCard'
import { PortalHousemateList } from '@/components/portal/PortalHousemateList'
import { PortalVisitNoticeCard } from '@/components/portal/PortalHousingOpsCards'
import { upcomingVisitsForUnit } from '@/lib/housing-ops/queries'
import { formatWindow } from '@/lib/housing-ops/format'
import { PortalWhoHelps } from '@/components/portal/PortalWhoHelps'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.apartment') }
}
export const dynamic = 'force-dynamic'

/**
 * My flat's own page, and the «Zuhause» tab: its name (editable by anyone who
 * lives there), address and rooms, the people in it — each a link to their
 * profile — the household's pages, and the next announced visit.
 *
 * It was a redirect to the overview, which made "Zuhause" a tab with nothing
 * of its own. Only the reader's own household is read: a placed client lives
 * in one flat, so the page is in their world by construction.
 */
export default async function PortalApartmentPage() {
  await requireResidentCookie('/login')
  const { t, locale } = await getRequestTranslator()
  const auth = await getPortalAuth()

  if (!auth) {
    return (
      <PageShell>
        <PageHeader title={t('nav.apartment')} />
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

  const now = new Date()
  const [placement, unit, members, visits] = await Promise.all([
    db.query.placement.findFirst({
      where: eq(placementTable.id, auth.placement.id),
      columns: { startDate: true, compatibilityScore: true },
    }),
    db.query.housingUnit.findFirst({
      where: eq(housingUnitTable.id, auth.placement.housingUnitId),
      columns: {
        address: true,
        nickname: true,
        totalRooms: true,
        quietHours: true,
        smokingAllowed: true,
        petsAllowed: true,
      },
    }),
    getActiveUnitMembers(auth.placement.housingUnitId),
    upcomingVisitsForUnit(auth.placement.housingUnitId, now),
  ])

  // The household's own pages, in the order the Zuhause group lists them.
  const householdLinks = [
    { href: '/portal/chores', label: t('nav.chores') },
    ...(BRAND.features.householdMoney
      ? [{ href: '/portal/expenses', label: t('nav.expenses') }]
      : []),
    { href: '/portal/rules', label: t('nav.rules') },
  ]

  return (
    <PageShell>
      <PageHeader title={t('nav.apartment')} />

      {placement ? (
        <PortalHousingCard
          placement={placement}
          housingUnit={unit}
          roommatesCount={Math.max(members.length - 1, 0)}
        />
      ) : null}

      {/* Only the NEXT visit: the page is about the flat, not a calendar. */}
      <PortalVisitNoticeCard
        visits={visits.slice(0, 1).map((visit) => ({
          id: visit.id,
          when: formatWindow(visit.from, visit.until, locale),
          who: visit.inspectorName ?? t('housing.inspection.whoUnknown'),
          why: t(`housing.inspection.kind.${visit.kind}`),
        }))}
        labels={{
          title: t('housing.inspection.title'),
          intro: t('housing.inspection.intro'),
          when: t('housing.inspection.when'),
          who: t('housing.inspection.who'),
          why: t('housing.inspection.why'),
          access: t('housing.inspection.access'),
        }}
      />

      <section className="card" aria-labelledby="apartment-residents">
        <h2 id="apartment-residents" className="text-lg font-semibold text-ui-text">
          {t('apartment.residents')}
        </h2>
        <PortalHousemateList
          members={members}
          viewerId={auth.resident.id}
          youLabel={t('apartment.you')}
        />
      </section>

      <nav className="card" aria-labelledby="apartment-household">
        <h2 id="apartment-household" className="text-lg font-semibold text-ui-text">
          {t('apartment.household')}
        </h2>
        <ul className="mt-2 divide-y divide-ui-border">
          {householdLinks.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="flex min-h-[48px] items-center font-medium text-brand-primary hover:underline"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <PortalWhoHelps area="living" t={t} />
    </PageShell>
  )
}
