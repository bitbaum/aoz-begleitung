import { PendingButton } from '@/components/ui/PendingButton'
import { STAFF_INTL } from '@/lib/config/staff-language'
import type { Metadata } from 'next'
import { ChevronDown } from 'lucide-react'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { MARKETPLACE_ADMIN_LABELS as L } from '@/lib/constants'
import { MARKETPLACE_KINDS, MARKETPLACE_TEXT_LIMITS } from '@/lib/config/marketplace'
import { formatPriceChf } from '@/lib/marketplace/format'
import {
  listStaffMarketplacePosts,
  hideMarketplacePost,
  unhideMarketplacePost,
  dismissMarketplaceReports,
  type MarketplacePostSummary,
} from '@/lib/actions/marketplace'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { getCurrentUser, hasPermission, requirePermission } from '@/lib/auth'

export const metadata: Metadata = { title: L.pageTitle }
export const dynamic = 'force-dynamic'

const STATUS_BADGE: Record<string, string> = {
  OPEN: 'badge-active',
  CLAIMED: 'badge-pending',
  CLOSED: 'badge-ended',
}

async function submitHide(formData: FormData): Promise<void> {
  'use server'
  await hideMarketplacePost(formData)
}

async function submitUnhide(formData: FormData): Promise<void> {
  'use server'
  await unhideMarketplacePost(formData)
}

async function submitDismiss(formData: FormData): Promise<void> {
  'use server'
  await dismissMarketplaceReports(formData)
}

function priceText(post: MarketplacePostSummary): string | null {
  if (MARKETPLACE_KINDS[post.kind].priced) {
    return post.priceChf === null ? L.priceOnRequest : formatPriceChf(post.priceChf, STAFF_INTL)
  }
  return null
}

/**
 * Moderation. The list is the staff member's own world (a demo persona sees
 * only invented posts, a real colleague only real ones) and puts posts with
 * open reports first, so the queue is the top of the page.
 */
export default async function MarketplaceAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requirePermission('marketplace:read')
  const staff = await getCurrentUser()
  const canModerate = !!staff && hasPermission(staff, 'marketplace:moderate')
  const params = await searchParams
  const shown = shownRows(params)
  const posts = await listStaffMarketplacePosts()

  return (
    <PageShell>
      <PageHeader title={L.pageTitle} description={L.pageDescription} />

      {posts.length === 0 ? (
        <EmptyState title={L.emptyTitle} />
      ) : (
        <>
          <div className="sheet">
            {posts.slice(0, shown).map((post) => {
              const price = priceText(post)
              return (
                // A reported post is work, so it is open; the rest is one line.
                <details
                  key={post.id}
                  className="group"
                  open={post.openReportCount > 0 || undefined}
                >
                  <summary className="sheet-row cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-x-3 gap-y-1.5 sm:flex-row sm:items-center">
                      <span className="w-full min-w-0 flex-1">
                        <span className="block font-medium leading-snug text-ui-text">
                          {post.title}
                        </span>
                        <span className="block text-sm leading-snug text-ui-muted">
                          {[L.kind[post.kind], price, post.postedByName, post.housingUnitCode]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      {post.openReportCount > 0 ? (
                        <span className="badge badge-alert">
                          {L.openReports(post.openReportCount)}
                        </span>
                      ) : post.hiddenByStaff ? (
                        <span className="badge badge-ended">{L.hiddenBadge}</span>
                      ) : post.expired ? (
                        <span className="badge badge-ended">{L.expired}</span>
                      ) : post.status !== 'OPEN' ? (
                        <span className={`badge ${STATUS_BADGE[post.status]}`}>
                          {L.status[post.status]}
                        </span>
                      ) : null}
                    </span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="px-4 pb-5 sm:px-5">
                    <p className="text-sm text-ui-text">{post.description}</p>
                    {post.swapWish ? (
                      <p className="mt-1 text-sm text-ui-text">
                        {L.swapWish}: {post.swapWish}
                      </p>
                    ) : null}
                    <p className="mt-1 text-sm text-ui-muted">
                      {[
                        L.category[post.category] ?? post.category,
                        `${L.reachLabel}: ${L.reach[post.reach]}`,
                        post.claimedByName ? `${L.claimedBy} ${post.claimedByName}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>

                    {post.photoIds.length > 0 ? (
                      <div className="mt-3 flex gap-2">
                        {post.photoIds.map((photoId) => (
                          <a
                            key={photoId}
                            href={`/api/portal/marketplace/photos/${photoId}`}
                            target="_blank"
                            rel="noopener"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/api/portal/marketplace/photos/${photoId}`}
                              alt={L.photoAlt}
                              loading="lazy"
                              className="h-20 w-20 rounded-md bg-ui-subtle object-cover"
                            />
                          </a>
                        ))}
                      </div>
                    ) : null}

                    {post.hiddenByStaff && post.hiddenReason ? (
                      <p className="mt-2 text-xs text-ui-muted">
                        {L.hiddenReasonShown}: {post.hiddenReason}
                      </p>
                    ) : null}

                    {post.reports.length > 0 ? (
                      <div className="mt-3">
                        <p className="eyebrow">{L.reportsTitle}</p>
                        <ul className="mt-1 space-y-1 text-sm text-ui-text">
                          {post.reports.map((report, index) => (
                            <li key={index}>
                              {L.reportReason[report.reason] ?? report.reason}
                              {report.note ? ` — ${report.note}` : ''}
                              {report.resolved ? (
                                <span className="text-ui-muted"> ({L.reportResolved})</span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {canModerate ? (
                      <div className="mt-4 flex flex-col gap-2 sm:max-w-sm">
                        {post.hiddenByStaff ? (
                          <form action={submitUnhide}>
                            <input type="hidden" name="id" value={post.id} />
                            <PendingButton className="btn-outline min-h-[44px] w-full px-4">
                              {L.unhide}
                            </PendingButton>
                          </form>
                        ) : (
                          <form action={submitHide} className="flex flex-col gap-2">
                            <input type="hidden" name="id" value={post.id} />
                            <label htmlFor={`hide-reason-${post.id}`} className="sr-only">
                              {L.hiddenReasonLabel}
                            </label>
                            <input
                              id={`hide-reason-${post.id}`}
                              name="reason"
                              maxLength={MARKETPLACE_TEXT_LIMITS.hiddenReason}
                              placeholder={L.hiddenReasonPlaceholder}
                              className="input min-h-[44px]"
                            />
                            <PendingButton className="btn-outline min-h-[44px] px-4">
                              {L.hide}
                            </PendingButton>
                          </form>
                        )}
                        {post.openReportCount > 0 ? (
                          <form action={submitDismiss}>
                            <input type="hidden" name="id" value={post.id} />
                            <PendingButton className="btn-ghost min-h-[44px] w-full px-4">
                              {L.dismissReports}
                            </PendingButton>
                          </form>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </details>
              )
            })}
          </div>
          <ShowMore
            path="/marketplace"
            params={params}
            shown={Math.min(shown, posts.length)}
            total={posts.length}
          />
        </>
      )}
    </PageShell>
  )
}
