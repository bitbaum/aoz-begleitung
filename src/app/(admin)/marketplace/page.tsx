import type { Metadata } from 'next'
import { EmptyState, ListShell, PageHeader, PageShell } from '@/components/ui/Page'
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
    return post.priceChf === null ? L.priceOnRequest : formatPriceChf(post.priceChf, 'de-CH')
  }
  return null
}

/**
 * Moderation. The list is the staff member's own world (a demo persona sees
 * only invented posts, a real colleague only real ones) and puts posts with
 * open reports first, so the queue is the top of the page.
 */
export default async function MarketplaceAdminPage() {
  await requirePermission('marketplace:read')
  const staff = await getCurrentUser()
  const canModerate = !!staff && hasPermission(staff, 'marketplace:moderate')
  const posts = await listStaffMarketplacePosts()

  return (
    <PageShell>
      <PageHeader title={L.pageTitle} description={L.pageDescription} />

      {posts.length === 0 ? (
        <EmptyState title={L.emptyTitle} />
      ) : (
        <ListShell>
          <div className="divide-y divide-ui-border">
            {posts.map((post) => {
              const price = priceText(post)
              return (
                <div key={post.id} className="px-4 py-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ui-text">{post.title}</span>
                        <span className={`badge ${STATUS_BADGE[post.status]}`}>
                          {L.status[post.status]}
                        </span>
                        <span className="chip chip-neutral">{L.nature[post.nature]}</span>
                        <span className="chip chip-neutral">{L.kind[post.kind]}</span>
                        {price ? <span className="chip chip-warning numeric">{price}</span> : null}
                        {post.expired ? (
                          <span className="badge badge-ended">{L.expired}</span>
                        ) : null}
                        {post.hiddenByStaff ? (
                          <span className="badge badge-alert">{L.hiddenBadge}</span>
                        ) : null}
                        {post.openReportCount > 0 ? (
                          <span className="badge badge-alert">
                            {L.openReports(post.openReportCount)}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-3 text-sm text-ui-muted">{post.description}</p>
                      {post.swapWish ? (
                        <p className="mt-1 text-sm text-ui-muted">
                          {L.swapWish}: {post.swapWish}
                        </p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-ui-muted">
                        <span>
                          {L.unit}: {post.housingUnitCode}
                        </span>
                        <span>
                          {L.postedBy}: {post.postedByName}
                        </span>
                        {post.claimedByName ? (
                          <span>
                            {L.claimedBy}: {post.claimedByName}
                          </span>
                        ) : null}
                        <span>{L.category[post.category] ?? post.category}</span>
                        <span>
                          {L.reachLabel}: {L.reach[post.reach]}
                        </span>
                      </div>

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
                    </div>

                    {canModerate ? (
                      <div className="flex shrink-0 flex-col gap-2 md:w-64">
                        {post.hiddenByStaff ? (
                          <form action={submitUnhide}>
                            <input type="hidden" name="id" value={post.id} />
                            <button type="submit" className="btn-outline min-h-[44px] w-full px-4">
                              {L.unhide}
                            </button>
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
                            <button type="submit" className="btn-outline min-h-[44px] px-4">
                              {L.hide}
                            </button>
                          </form>
                        )}
                        {post.openReportCount > 0 ? (
                          <form action={submitDismiss}>
                            <input type="hidden" name="id" value={post.id} />
                            <button type="submit" className="btn-ghost min-h-[44px] w-full px-4">
                              {L.dismissReports}
                            </button>
                          </form>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </ListShell>
      )}
    </PageShell>
  )
}
