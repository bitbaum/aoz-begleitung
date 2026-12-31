import { PendingButton } from '@/components/ui/PendingButton'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireResidentCookie, getPortalAuth } from '@/lib/portal-auth'
import type { MessageKey } from '@/lib/i18n'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import { EmptyState, PageHeader, PageShell, SectionHeader } from '@/components/ui/Page'
import { MarketplacePostForm } from '@/components/portal/MarketplacePostForm'
import { BRAND } from '@/lib/config/brand'
import {
  MARKETPLACE_KINDS,
  MARKETPLACE_CATEGORIES,
  MARKETPLACE_CATEGORY_LABEL_KEYS,
  MARKETPLACE_NATURE_LABEL_KEYS,
  MARKETPLACE_NATURES,
  MARKETPLACE_REACH_LABEL_KEYS,
  MARKETPLACE_REACH_VALUES,
  MARKETPLACE_REPORT_REASONS,
  MARKETPLACE_REPORT_REASON_LABEL_KEYS,
  MARKETPLACE_STATUS_LABEL_KEYS,
  MARKETPLACE_TEXT_LIMITS,
  availableKinds,
  kindsOfNature,
  needsRenewal,
  type MarketplaceNature,
} from '@/lib/config/marketplace'
import {
  BOARD_KEYS,
  BOARD_SPEC,
  applyBoardQuery,
  boardIsNarrowed,
  parseBoardQuery,
} from '@/lib/marketplace/board-query'
import { FilterBar, filterBarLabels } from '@/components/lists/FilterBar'
import { listkitFilterBar } from '@/components/lists/filter-model'
import { formatBoardDate, formatPriceChf } from '@/lib/marketplace/format'
import {
  listPortalMarketplacePosts,
  claimMarketplacePost,
  closeMarketplacePost,
  releaseMarketplaceClaim,
  reopenMarketplacePost,
  deleteMarketplacePost,
  renewMarketplacePost,
  reportMarketplacePost,
  type MarketplaceActionResult,
  type MarketplacePostSummary,
} from '@/lib/actions/marketplace'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.marketplace') }
}
export const dynamic = 'force-dynamic'

const STATUS_BADGE: Record<string, string> = {
  OPEN: 'badge-active',
  CLAIMED: 'badge-pending',
  CLOSED: 'badge-ended',
}

/** What an action sends the reader back with, and the sentence for it. */
const OK_KEYS: Record<string, MessageKey> = {
  claimed: 'marketplace.okClaimed',
  closed: 'marketplace.okClosed',
  open: 'marketplace.okOpen',
  deleted: 'marketplace.okDeleted',
  reported: 'marketplace.okReported',
}
const ERROR_KEYS: Record<string, MessageKey> = {
  contact: 'marketplace.errorContact',
  gone: 'marketplace.errorGone',
  failed: 'error.saveFailed',
}

/** Back to the board with the outcome said, whichever way it went. */
function report(result: MarketplaceActionResult, ok: string, refused = 'failed'): never {
  const error = result.code === 'CONTACT_NEEDED' ? 'contact' : refused
  redirect(`/portal/marketplace?${result.success ? `ok=${ok}` : `error=${error}`}`)
}

async function submitClaimPost(formData: FormData): Promise<void> {
  'use server'
  report(await claimMarketplacePost(formData), 'claimed', 'gone')
}

async function submitClosePost(formData: FormData): Promise<void> {
  'use server'
  report(await closeMarketplacePost(formData), 'closed')
}

async function submitReleaseClaim(formData: FormData): Promise<void> {
  'use server'
  report(await releaseMarketplaceClaim(formData), 'open')
}

async function submitReopenPost(formData: FormData): Promise<void> {
  'use server'
  report(await reopenMarketplacePost(formData), 'open')
}

async function submitDeletePost(formData: FormData): Promise<void> {
  'use server'
  report(await deleteMarketplacePost(formData), 'deleted')
}

async function submitRenewPost(formData: FormData): Promise<void> {
  'use server'
  report(await renewMarketplacePost(formData), 'open')
}

async function submitReportPost(formData: FormData): Promise<void> {
  'use server'
  report(await reportMarketplacePost(formData), 'reported')
}

type Params = Record<string, string | string[] | undefined>
type Props = { searchParams: Promise<Params> }

export default async function PortalMarketplacePage({ searchParams }: Props) {
  await requireResidentCookie('/login')
  const params = await searchParams
  const { t, locale } = await getRequestTranslator()
  const intlTag = LOCALES[locale].intlTag
  const query = parseBoardQuery(params)
  const selectedNature = query.facets[BOARD_KEYS.nature]?.[0] as MarketplaceNature | undefined
  const salesEnabled = BRAND.features.marketplaceSales

  const [auth, posts] = await Promise.all([getPortalAuth(), listPortalMarketplacePosts()])
  const me = auth?.resident.id ?? null
  const now = new Date()

  const allOwn = posts?.own ?? []
  const allOpen = posts?.open ?? []
  const own = applyBoardQuery(allOwn, query)
  const open = applyBoardQuery(allOpen, query)
  const boardIsEmpty = allOwn.length === 0 && allOpen.length === 0
  const narrowed = boardIsNarrowed(query)
  const okKey = OK_KEYS[String(params.ok)]
  const errorKey = ERROR_KEYS[String(params.error)]

  function ActionButton({
    action,
    id,
    label,
    variant = 'btn-outline',
  }: {
    action: (formData: FormData) => void
    id: string
    label: string
    variant?: string
  }) {
    return (
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <PendingButton className={`${variant} min-h-[44px] px-4`}>{label}</PendingButton>
      </form>
    )
  }

  /** What the post asks in return: a price, a swap, or nothing at all. */
  function PriceChip({ post }: { post: MarketplacePostSummary }) {
    if (MARKETPLACE_KINDS[post.kind].priced && post.priceChf !== null && post.priceChf > 0) {
      return (
        <span className="chip chip-warning numeric font-semibold">
          {formatPriceChf(post.priceChf, intlTag)}
        </span>
      )
    }
    if (MARKETPLACE_KINDS[post.kind].priced && post.priceChf === null) {
      return <span className="chip chip-warning">{t('marketplace.priceOnRequest')}</span>
    }
    // «Tauschen» stands right beside it.
    if (MARKETPLACE_KINDS[post.kind].swap) return null
    return <span className="chip chip-success">{t('marketplace.chipFree')}</span>
  }

  function renderPost(post: MarketplacePostSummary) {
    const isPoster = post.postedById === me
    const isClaimer = post.claimedById === me
    const canSeeOtherContact = isPoster || isClaimer
    // Optional only while the poster can be reached.
    const claimContactKey: MessageKey = post.hasContact
      ? 'marketplace.claimContactField'
      : 'marketplace.formContact'

    return (
      <article key={post.id} className="card overflow-hidden">
        {post.photoIds.length > 0 ? (
          <div className="-mx-4 -mt-4 mb-3 flex snap-x gap-1 overflow-x-auto">
            {post.photoIds.map((photoId, index) => (
              <a
                key={photoId}
                href={`/api/portal/marketplace/photos/${photoId}`}
                target="_blank"
                rel="noopener"
                className={`shrink-0 snap-start ${post.photoIds.length === 1 ? 'w-full' : 'w-4/5 sm:w-1/2'}`}
              >
                {/* Served from Postgres by our own route, per reader — not a
                    candidate for next/image optimisation. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/portal/marketplace/photos/${photoId}`}
                  alt={`${t('marketplace.photoAlt')} ${index + 1}: ${post.title}`}
                  loading="lazy"
                  className="aspect-[4/3] w-full bg-ui-subtle object-cover"
                />
              </a>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <span className="chip chip-neutral">{t(MARKETPLACE_KINDS[post.kind].labelKey)}</span>
          <PriceChip post={post} />
          {post.status !== 'OPEN' ? (
            <span className={`badge ${STATUS_BADGE[post.status]}`}>
              {t(MARKETPLACE_STATUS_LABEL_KEYS[post.status])}
            </span>
          ) : null}
          {post.reach !== 'ORGANISATION' ? (
            <span className="chip chip-neutral">{t(MARKETPLACE_REACH_LABEL_KEYS[post.reach])}</span>
          ) : null}
          {isPoster ? <span className="chip chip-info">{t('marketplace.mine')}</span> : null}
        </div>

        <h3 className="written mt-2 text-base font-semibold text-ui-text">{post.title}</h3>
        <p className="written mt-1 whitespace-pre-line text-sm text-ui-muted">{post.description}</p>

        {post.swapWish ? (
          <p className="mt-2 text-sm text-ui-text">
            <span className="eyebrow">{t('marketplace.swapWishLabel')}</span> {post.swapWish}
          </p>
        ) : null}

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ui-muted">
          <span>
            {t(MARKETPLACE_CATEGORY_LABEL_KEYS[post.category] ?? 'marketplace.categoryOther')}
          </span>
          <span>
            {t('marketplace.postedBy')}: {post.postedByName}
          </span>
          <span className="numeric">
            {t('marketplace.postedAgo')}: {formatBoardDate(post.createdAt, intlTag)}
          </span>
          {post.claimedByName ? (
            <span>
              {t('marketplace.claimedBy')}: {post.claimedByName}
            </span>
          ) : null}
          {isPoster && post.status === 'OPEN' && !post.expired ? (
            <span className="numeric">
              {t('marketplace.visibleUntil')}: {formatBoardDate(post.expiresAt, intlTag)}
            </span>
          ) : null}
        </div>

        {isPoster && post.hiddenByStaff ? (
          <p className="mt-2 alert-error text-sm">
            {t('marketplace.hiddenNotice')}
            {post.hiddenReason ? `: ${post.hiddenReason}` : ''}
          </p>
        ) : null}

        {/* Only ever reaches the two people the handover is between — the
            server drops both notes from the payload for everyone else. */}
        {canSeeOtherContact && post.contactNote && !isPoster ? (
          <p className="mt-2 rounded-md bg-ui-subtle px-3 py-2 text-sm text-ui-text">
            <span className="eyebrow">{t('marketplace.posterContact')}</span> {post.contactNote}
          </p>
        ) : null}
        {isPoster && post.claimContactNote ? (
          <p className="mt-2 rounded-md bg-ui-subtle px-3 py-2 text-sm text-ui-text">
            <span className="eyebrow">{t('marketplace.claimerContact')}</span>{' '}
            {post.claimContactNote}
          </p>
        ) : null}

        {isPoster && post.status === 'OPEN' && (post.expired || needsRenewal(post, now)) ? (
          <div className="mt-3 rounded-md bg-ui-subtle px-3 py-2">
            <p className="text-sm text-ui-text">
              {post.expired ? `${t('marketplace.expired')}. ` : ''}
              {t('marketplace.stillAvailable')}
            </p>
            <div className="mt-2">
              <ActionButton
                action={submitRenewPost}
                id={post.id}
                label={t('marketplace.renew')}
                variant="btn-primary"
              />
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-2">
          {post.status === 'OPEN' && !isPoster ? (
            <details className="w-full">
              <summary className="btn-soft w-full cursor-pointer list-none sm:w-auto [&::-webkit-details-marker]:hidden">
                {t(MARKETPLACE_KINDS[post.kind].claimLabelKey)}
              </summary>
              <form
                action={submitClaimPost}
                className="mt-3 flex w-full flex-col gap-2 sm:flex-row"
              >
                <input type="hidden" name="id" value={post.id} />
                <label className="sr-only" htmlFor={`claim-contact-${post.id}`}>
                  {t(claimContactKey)}
                </label>
                <input
                  id={`claim-contact-${post.id}`}
                  name="claimContactNote"
                  maxLength={MARKETPLACE_TEXT_LIMITS.contactNote}
                  required={!post.hasContact}
                  placeholder={t(claimContactKey)}
                  className="input min-h-[44px] flex-1"
                />
                <PendingButton className="btn-primary min-h-[44px] px-4">
                  {t('messages.send')}
                </PendingButton>
              </form>
            </details>
          ) : null}

          {post.status === 'OPEN' && isPoster ? (
            <ActionButton
              action={submitDeletePost}
              id={post.id}
              label={t('marketplace.delete')}
              variant="btn-ghost"
            />
          ) : null}

          {post.status === 'CLAIMED' && (isPoster || isClaimer) ? (
            <>
              <ActionButton
                action={submitClosePost}
                id={post.id}
                label={t('marketplace.handover')}
              />
              <ActionButton
                action={submitReleaseClaim}
                id={post.id}
                label={t('marketplace.release')}
                variant="btn-ghost"
              />
            </>
          ) : null}

          {post.status === 'CLOSED' && isPoster ? (
            <ActionButton
              action={submitReopenPost}
              id={post.id}
              label={t('marketplace.reopen')}
              variant="btn-ghost"
            />
          ) : null}
        </div>

        {!isPoster ? (
          <details className="mt-2 text-sm">
            <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-ui-muted">
              {t('marketplace.report')}
            </summary>
            <form action={submitReportPost} className="mt-2 grid gap-2">
              <input type="hidden" name="id" value={post.id} />
              <label className="label" htmlFor={`report-reason-${post.id}`}>
                {t('marketplace.reportReasonLabel')}
              </label>
              <select id={`report-reason-${post.id}`} name="reason" className="input" required>
                {MARKETPLACE_REPORT_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {t(MARKETPLACE_REPORT_REASON_LABEL_KEYS[reason])}
                  </option>
                ))}
              </select>
              <label className="label" htmlFor={`report-note-${post.id}`}>
                {t('marketplace.reportNote')}
              </label>
              <input
                id={`report-note-${post.id}`}
                name="note"
                maxLength={MARKETPLACE_TEXT_LIMITS.reportNote}
                className="input"
              />
              <div>
                <PendingButton className="btn-outline min-h-[44px] px-4">
                  {t('marketplace.reportSubmit')}
                </PendingButton>
              </div>
            </form>
          </details>
        ) : null}
      </article>
    )
  }

  const kindOptions = (
    selectedNature ? kindsOfNature(selectedNature) : availableKinds(salesEnabled)
  ).filter((kind) => availableKinds(salesEnabled).includes(kind))
  const categoryOptions = selectedNature
    ? MARKETPLACE_CATEGORIES[selectedNature]
    : MARKETPLACE_NATURES.flatMap((nature) => MARKETPLACE_CATEGORIES[nature]).filter(
        (value, index, all) => all.indexOf(value) === index,
      )
  const filterLabels = filterBarLabels(t)
  const filterView = listkitFilterBar({
    path: '/portal/marketplace',
    params,
    spec: BOARD_SPEC,
    query,
    // The banner from the last action is not part of a filter.
    drop: ['ok', 'error'],
    search: {
      label: t('marketplace.searchLabel'),
      placeholder: t('marketplace.searchPlaceholder'),
    },
    facets: [
      {
        key: BOARD_KEYS.nature,
        label: t('listFilter.show'),
        anyLabel: t('marketplace.filterAll'),
        options: MARKETPLACE_NATURES.map((value) => ({
          value,
          label: t(MARKETPLACE_NATURE_LABEL_KEYS[value]),
        })),
      },
      {
        key: BOARD_KEYS.free,
        label: t('marketplace.filterFreeOnly'),
        options: [{ value: '1', label: t('marketplace.filterFreeOnly') }],
      },
      {
        key: BOARD_KEYS.kind,
        label: t('marketplace.filterKind'),
        anyLabel: t('marketplace.filterAny'),
        options: kindOptions.map((kind) => ({
          value: kind,
          label: t(MARKETPLACE_KINDS[kind].labelKey),
        })),
      },
      {
        key: BOARD_KEYS.category,
        label: t('marketplace.filterCategory'),
        anyLabel: t('marketplace.filterAny'),
        options: categoryOptions.map((category) => ({
          value: category,
          label: t(MARKETPLACE_CATEGORY_LABEL_KEYS[category]),
        })),
      },
      {
        key: BOARD_KEYS.reach,
        label: t('marketplace.filterReach'),
        anyLabel: t('marketplace.filterAny'),
        options: MARKETPLACE_REACH_VALUES.map((reach) => ({
          value: reach,
          label: t(MARKETPLACE_REACH_LABEL_KEYS[reach]),
        })),
      },
    ],
  })

  return (
    <PageShell>
      <PageHeader title={t('marketplace.title')} description={t('marketplace.subtitle')} />

      {okKey ? (
        <p className="alert-success" role="status">
          {t(okKey)}
        </p>
      ) : null}
      {errorKey ? (
        <p className="alert-error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      {/* Stated where people post, not buried in help: own goods may be sold,
          help is always free, and paid work has its own channel. */}
      <p className="text-sm text-ui-muted">
        {salesEnabled ? t('marketplace.moneyRule') : t('marketplace.noMoney')}
      </p>

      {/* Without a placement the create action has no unit to file a post
          under, so say so instead of offering a form that cannot work. */}
      {posts ? (
        <MarketplacePostForm kinds={availableKinds(salesEnabled)} startOpen={boardIsEmpty} />
      ) : (
        <EmptyState title={t('placement.none')} />
      )}

      {posts && !boardIsEmpty ? (
        <FilterBar
          labels={filterLabels}
          view={filterView}
          result={`${filterLabels.results}: ${own.length + open.length}`}
        />
      ) : null}

      {!posts ? null : boardIsEmpty ? (
        <EmptyState
          title={t('marketplace.emptyInviteTitle')}
          description={t('marketplace.emptyInviteBody')}
        />
      ) : own.length === 0 && open.length === 0 ? (
        <EmptyState
          title={narrowed ? t('marketplace.emptyFiltered') : t('marketplace.emptyOpen')}
          action={
            narrowed ? (
              <Link
                href={filterView.clearHref ?? '/portal/marketplace'}
                className="btn-outline min-h-[44px] px-4"
              >
                {t('marketplace.filterClear')}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          {open.length > 0 ? (
            <section className="space-y-3">
              <SectionHeader title={t('marketplace.otherUnits')} />
              <div className="grid gap-3 sm:grid-cols-2">{open.map(renderPost)}</div>
            </section>
          ) : null}
          {own.length > 0 ? (
            <section className="space-y-3">
              <SectionHeader title={t('marketplace.ownUnit')} />
              <div className="grid gap-3 sm:grid-cols-2">{own.map(renderPost)}</div>
            </section>
          ) : null}
        </>
      )}
    </PageShell>
  )
}
