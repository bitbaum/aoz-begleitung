import { STAFF_INTL } from '@/lib/config/staff-language'
import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { PageHeader, PageShell, SectionHeader } from '@/components/ui/Page'
import { PartnerLinkIssuer } from '@/components/opportunities/PartnerLinkIssuer'
import { partnerLinksOverview } from '@/lib/data/board'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { revokePartnerLink } from '@/lib/actions/board'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'
import { viewerWorld } from '@/lib/simulation/world'

export const metadata: Metadata = { title: B.partnersTitle }
export const dynamic = 'force-dynamic'

function formatDay(value: Date | null): string {
  return value ? new Intl.DateTimeFormat(STAFF_INTL, { dateStyle: 'medium' }).format(value) : '—'
}

/**
 * Partner links (strategy §3.8): one no-account link per organisation, where
 * it posts a place for staff to approve and sees its listings' status and
 * interest counts — never names.
 */
export default async function PartnerLinksPage() {
  const staff = await requirePermission('opportunities:read')
  // Partner links are shared REAL reference data (organisations, no people):
  // a /demo persona sees them but is not offered issuing or revoking one.
  const canWrite = hasPermission(staff, 'opportunities:write') && !viewerWorld(staff)
  const links = await partnerLinksOverview()

  return (
    <PageShell>
      <PageHeader
        title={B.partnersTitle}
        description={B.partnersDescription}
        backHref="/opportunities"
        backLabel={B.partnersBack}
      />

      {canWrite ? (
        <section className="card">
          <SectionHeader title={B.partnerNewTitle} description={B.partnerNewHint} />
          <div className="mt-4">
            <PartnerLinkIssuer />
          </div>
        </section>
      ) : null}

      <section className="card">
        <SectionHeader title={B.partnerListTitle} />
        {links.length === 0 ? (
          <p className="mt-3 text-sm text-ui-muted">{B.partnerListEmpty}</p>
        ) : (
          <ul className="mt-3 divide-y divide-ui-border">
            {links.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-ui-text">{link.organisation}</p>
                  <p className="text-xs text-ui-muted">
                    {B.partnerCreated} {formatDay(link.createdAt)} · {B.partnerLastUsed}{' '}
                    {formatDay(link.lastUsedAt)} · {link.listingCount} {B.partnerListings}
                  </p>
                </div>
                {link.revokedAt ? (
                  <span className="chip chip-neutral">
                    {B.partnerRevoked} {formatDay(link.revokedAt)}
                  </span>
                ) : canWrite ? (
                  <ConfirmDialog
                    title={B.partnerRevokeAsk}
                    message={B.partnerRevokeAskBody}
                    confirmLabel={B.partnerRevoke}
                    variant="danger"
                    onConfirm={revokePartnerLink.bind(null, link.id)}
                  >
                    <button type="button" className="btn-ghost min-h-[44px]">
                      {B.partnerRevoke}
                    </button>
                  </ConfirmDialog>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageShell>
  )
}
