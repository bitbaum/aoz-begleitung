import type { Metadata } from 'next'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { requireResidentCookie, getPortalAuth } from '@/lib/portal-auth'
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
  applyBoardQuery,
  boardHref,
  boardIsNarrowed,
  parseBoardQuery,
} from '@/lib/marketplace/board-query'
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

async function submitClaimPost(formData: FormData): Promise<void> {
  'use server'
  await claimMarketplacePost(formData)
}

async function submitClosePost(formData: FormData): Promise<void> {
  'use server'
  await closeMarketplacePost(formData)
}

async function submitReleaseClaim(formData: FormData): Promise<void> {
  'use server'
  await releaseMarketplaceClaim(formData)
}

async function submitReopenPost(formData: FormData): Promise<void> {
  'use server'
  await reopenMarketplacePost(formData)
}

async function submitDeletePost(formData: FormData): Promise<void> {
  'use server'
  await deleteMarketplacePost(formData)
}

async function submitRenewPost(formData: FormData): Promise<void> {
  'use server'
  await renewMarketplacePost(formData)
}

async function submitReportPost(formData: FormData): Promise<void> {
  'use server'
  await reportMarketplacePost(formData)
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
  const selected = (key: string) => query.facets[key]?.[0] ?? null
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
        <button type="submit" className={`${variant} min-h-[44px] px-4`}>
          {label}
        </button>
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
    if (MARKETPLACE_KINDS[post.kind].swap) {
      return <span className="chip chip-info">{t('marketplace.chipSwap')}</span>
    }
    return <span className="chip chip-success">{t('marketplace.chipFree')}</span>
  }

  function renderPost(post: MarketplacePostSummary) {
    const isPoster = post.postedById === me
    const isClaimer = post.claimedById === me
    const canSeeOtherContact = isPoster || isClaimer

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

        <h3 className="mt-2 text-base font-semibold text-ui-text">{post.title}</h3>
        <p className="mt-1 whitespace-pre-line text-sm text-ui-muted">{post.description}</p>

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
            <form action={submitClaimPost} className="flex w-full flex-col gap-2 sm:flex-row">
              <input type="hidden" name="id" value={post.id} />
              <label className="sr-only" htmlFor={`claim-contact-${post.id}`}>
                {t('marketplace.claimContactField')}
              </label>
              <input
                id={`claim-contact-${post.id}`}
                name="claimContactNote"
                maxLength={MARKETPLACE_TEXT_LIMITS.contactNote}
                placeholder={t('marketplace.claimContactField')}
                className="input min-h-[44px] flex-1"
              />
              <button type="submit" className="btn-primary min-h-[44px] px-4">
                {t(MARKETPLACE_KINDS[post.kind].claimLabelKey)}
              </button>
            </form>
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
                <button type="submit" className="btn-outline min-h-[44px] px-4">
                  {t('marketplace.reportSubmit')}
                </button>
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
  const freeOnly = selected(BOARD_KEYS.free) !== null

  return (
    <PageShell>
      <PageHeader title={t('marketplace.title')} description={t('marketplace.subtitle')} />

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
        <section className="space-y-3" aria-label={t('marketplace.searchLabel')}>
          <form action="/portal/marketplace" method="get" className="flex gap-2" role="search">
            {Object.entries(query.facets).map(([key, values]) => (
              <input key={key} type="hidden" name={key} value={values.join(',')} />
            ))}
            <label htmlFor="mp-search" className="sr-only">
              {t('marketplace.searchLabel')}
            </label>
            <input
              id="mp-search"
              name="q"
              type="search"
              defaultValue={query.q}
              placeholder={t('marketplace.searchPlaceholder')}
              className="input min-h-[44px] flex-1"
            />
            <button
              type="submit"
              className="btn-primary min-h-[44px] px-4"
              aria-label={t('marketplace.searchSubmit')}
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>
          </form>

          <ChipRow>
            <FilterLink
              href={boardHref(params, query, BOARD_KEYS.nature, null)}
              active={!selectedNature}
            >
              {t('marketplace.filterAll')}
            </FilterLink>
            {MARKETPLACE_NATURES.map((value) => (
              <FilterLink
                key={value}
                href={boardHref(params, query, BOARD_KEYS.nature, value)}
                active={selectedNature === value}
              >
                {t(MARKETPLACE_NATURE_LABEL_KEYS[value])}
              </FilterLink>
            ))}
            <FilterLink
              href={boardHref(params, query, BOARD_KEYS.free, freeOnly ? null : '1')}
              active={freeOnly}
            >
              {t('marketplace.filterFreeOnly')}
            </FilterLink>
          </ChipRow>

          <ChipRow label={t('marketplace.filterKind')}>
            <FilterLink
              href={boardHref(params, query, BOARD_KEYS.kind, null)}
              active={!selected(BOARD_KEYS.kind)}
            >
              {t('marketplace.filterAny')}
            </FilterLink>
            {kindOptions.map((kind) => (
              <FilterLink
                key={kind}
                href={boardHref(params, query, BOARD_KEYS.kind, kind)}
                active={selected(BOARD_KEYS.kind) === kind}
              >
                {t(MARKETPLACE_KINDS[kind].labelKey)}
              </FilterLink>
            ))}
          </ChipRow>

          <ChipRow label={t('marketplace.filterCategory')}>
            <FilterLink
              href={boardHref(params, query, BOARD_KEYS.category, null)}
              active={!selected(BOARD_KEYS.category)}
            >
              {t('marketplace.filterAny')}
            </FilterLink>
            {categoryOptions.map((category) => (
              <FilterLink
                key={category}
                href={boardHref(params, query, BOARD_KEYS.category, category)}
                active={selected(BOARD_KEYS.category) === category}
              >
                {t(MARKETPLACE_CATEGORY_LABEL_KEYS[category])}
              </FilterLink>
            ))}
          </ChipRow>

          <ChipRow label={t('marketplace.filterReach')}>
            <FilterLink
              href={boardHref(params, query, BOARD_KEYS.reach, null)}
              active={!selected(BOARD_KEYS.reach)}
            >
              {t('marketplace.filterAny')}
            </FilterLink>
            {MARKETPLACE_REACH_VALUES.map((reach) => (
              <FilterLink
                key={reach}
                href={boardHref(params, query, BOARD_KEYS.reach, reach)}
                active={selected(BOARD_KEYS.reach) === reach}
              >
                {t(MARKETPLACE_REACH_LABEL_KEYS[reach])}
              </FilterLink>
            ))}
          </ChipRow>
        </section>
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
              <Link href="/portal/marketplace" className="btn-outline min-h-[44px] px-4">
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

/** One horizontally scrolling row of filter chips: one line on a phone, never a wall. */
function ChipRow({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      {label ? <span className="shrink-0 text-xs text-ui-muted">{label}</span> : null}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{children}</div>
    </div>
  )
}

function FilterLink({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`min-h-[44px] shrink-0 inline-flex items-center gap-2 whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? 'bg-brand-primary text-ui-on-accent'
          : 'bg-ui-subtle text-ui-muted hover:bg-ui-border'
      }`}
    >
      {children}
    </Link>
  )
}
