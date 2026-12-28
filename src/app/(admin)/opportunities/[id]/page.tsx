import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getCurrentUser, requirePermission } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { ButtonLink } from '@/components/ui/Button'
import { PageHeader, PageShell, SectionHeader } from '@/components/ui/Page'
import { ApplicantPipeline } from '@/components/opportunities/ApplicantPipeline'
import { AddApplicantForm } from '@/components/opportunities/AddApplicantForm'
import {
  APPLICATIONS_REVIEW_PATH,
  OPPORTUNITY_KIND_LABELS,
  OPPORTUNITY_STATUS_BADGES,
  OPPORTUNITY_STATUS_LABELS,
  permitStatement,
} from '@/lib/config/opportunities'
import { getOpportunityDetail, residentsAvailableFor } from '@/lib/data/opportunities'
import { prepareForPage } from '@/lib/prepared/load'
import { mayAttachPeople, openSeats } from '@/lib/opportunities/pipeline'
import { publishOpportunityFromDetail } from '@/lib/actions/opportunities'
import { residentOptionLabel } from '@/lib/utils/resident-name'
import { OPPORTUNITIES_ADMIN_LABELS as L } from '@/lib/constants'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'
import { listingFeedback, listingSource } from '@/lib/data/board'
import { PROGRAMME_LABELS, readProgramme } from '@/lib/config/programmes'
import {
  ListingFeedbackPanel,
  ListingSourcePanel,
  ListingTakenControl,
} from '@/components/opportunities/ListingBoardPanels'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
  /** A refused publish comes back here with the gate's own words. */
  searchParams: Promise<{ error?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const opportunity = await getOpportunityDetail(id, (await getCurrentUser()) ?? {})
  return { title: opportunity?.title ?? L.pageTitle }
}

function formatDate(value: Date | null): string | null {
  return value ? new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium' }).format(value) : null
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-1 text-sm text-ui-text">{value}</dd>
    </div>
  )
}

export default async function OpportunityDetailPage({ params, searchParams }: Props) {
  const staff = await requirePermission('opportunities:read')
  const canWrite = hasPermission(staff, 'opportunities:write')
  const { id } = await params
  const { error } = await searchParams

  const opportunity = await getOpportunityDetail(id, staff)
  if (!opportunity) notFound()

  const [available, source, feedback] = await Promise.all([
    canWrite && mayAttachPeople(opportunity.status) ? residentsAvailableFor(id, staff) : [],
    listingSource(id, staff),
    listingFeedback(id, staff),
  ])
  const prepared = new Map(
    (
      await Promise.all(
        (canWrite ? opportunity.applications : []).map(
          async ({ id: applicationId }) =>
            [applicationId, await prepareForPage(staff, `quiet:${applicationId}`)] as const,
        ),
      )
    ).flatMap(([applicationId, work]) => (work ? [[applicationId, work] as const] : [])),
  )
  const programme = readProgramme(opportunity.programme)
  const stages = opportunity.applications.map((a) => a.stage)
  const free = openSeats(opportunity, stages)
  // Read WITH the kind: a paid job at the NONE default is "not yet settled",
  // never «Keine Bewilligung nötig» or «Unbezahlter Einsatz».
  const permit = permitStatement(opportunity.kind, opportunity.permitRequirement)

  return (
    <PageShell>
      <PageHeader
        eyebrow={OPPORTUNITY_KIND_LABELS[opportunity.kind]}
        title={opportunity.title}
        description={opportunity.organisation}
        backHref="/opportunities"
        backLabel={L.detailBack}
        actions={
          canWrite ? (
            <>
              <ButtonLink href={`/opportunities/${id}/edit`} variant="outline">
                {L.edit}
              </ButtonLink>
              {/* A draft could only be published from /edit, while this page
                  told the coach «Erst veröffentlichen». Same action, same
                  work-permit gate; a refusal returns here as `?error=`. */}
              {opportunity.status === 'DRAFT' ? (
                <form action={publishOpportunityFromDetail.bind(null, id)}>
                  <button type="submit" className="btn-primary">
                    {L.publish}
                  </button>
                </form>
              ) : null}
            </>
          ) : undefined
        }
      />

      {error ? (
        <p className="alert-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className={`badge ${OPPORTUNITY_STATUS_BADGES[opportunity.status]}`}>
          {OPPORTUNITY_STATUS_LABELS[opportunity.status]}
        </span>
        <span className="numeric text-sm text-ui-muted">
          {free === null ? L.seatsUnknown : free === 0 ? L.seatsFull : `${free} ${L.seatsFree}`}
        </span>
        {source ? (
          <span className="chip chip-info">
            {source.kind === 'CLIENT' ? B.chipFromClient : B.chipFromPartner}
          </span>
        ) : null}
      </div>

      {/* Whether new people can still raise their hand. A published place
          leaves the open board once it is taken. @see isOpenForNewPeople */}
      {canWrite && opportunity.status === 'PUBLISHED' ? (
        <ListingTakenControl opportunityId={id} takenAt={opportunity.takenAt} full={free === 0} />
      ) : null}

      {source ? (
        <ListingSourcePanel opportunityId={id} kind={opportunity.kind} source={source} />
      ) : null}

      <section className="card">
        <SectionHeader title={L.sectionDetails} />
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ui-text">
          {opportunity.description}
        </p>
        <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label={L.organisation} value={opportunity.organisation} />
          {opportunity.directoryEntry ? (
            <div>
              <dt className="eyebrow">{L.directoryEntry}</dt>
              <dd className="mt-1 text-sm">
                <Link
                  href={`/directory?q=${encodeURIComponent(opportunity.directoryEntry.name)}#entry-${opportunity.directoryEntry.id}`}
                  className="text-action hover:underline"
                >
                  {opportunity.directoryEntry.name}
                  {opportunity.directoryEntry.town ? ` · ${opportunity.directoryEntry.town}` : ''}
                </Link>
              </dd>
            </div>
          ) : null}
          <Detail label={L.location} value={opportunity.location} />
          <Detail label={L.schedule} value={opportunity.schedule} />
          <Detail
            label={L.hoursPerWeek}
            value={opportunity.hoursPerWeek ? String(opportunity.hoursPerWeek) : null}
          />
          <Detail label={L.startsAt} value={formatDate(opportunity.startsAt)} />
          <Detail label={L.endsAt} value={formatDate(opportunity.endsAt)} />
          <Detail label={B.programmeField} value={programme ? PROGRAMME_LABELS[programme] : null} />
        </dl>
        {opportunity.typicalDay ? (
          <div className="mt-5">
            <p className="eyebrow">{B.typicalDayField}</p>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ui-text">
              {opportunity.typicalDay}
            </p>
          </div>
        ) : null}
      </section>

      <section className="card">
        <SectionHeader title={L.sectionRequirements} description={L.requirementsHint} />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className={`chip ${permit.badge}`}>{permit.label}</span>
          <span className="chip chip-neutral">
            {opportunity.germanLevel
              ? `${L.germanLevel} ${opportunity.germanLevel}`
              : L.germanLevelAny}
          </span>
        </div>
        <p className={`mt-3 text-sm ${permit.needsAction ? 'alert-warning' : 'text-ui-muted'}`}>
          {permit.hint}
        </p>
        {opportunity.requirementNote ? (
          <p className="mt-2 text-sm text-ui-text">{opportunity.requirementNote}</p>
        ) : null}
      </section>

      {opportunity.contactName ||
      opportunity.contactEmail ||
      opportunity.contactPhone ||
      opportunity.website ? (
        <section className="card">
          <SectionHeader title={L.sectionContact} />
          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label={L.contactName} value={opportunity.contactName} />
            <Detail label={L.contactEmail} value={opportunity.contactEmail} />
            <Detail label={L.contactPhone} value={opportunity.contactPhone} />
            <Detail label={L.website} value={opportunity.website} />
          </dl>
        </section>
      ) : null}

      <ListingFeedbackPanel
        opportunityId={id}
        canWrite={canWrite}
        checkIns={feedback.checkIns}
        corrections={feedback.corrections}
      />

      <section className="card">
        <SectionHeader
          title={L.sectionApplicants}
          description={L.evidenceHint}
          actions={
            opportunity.applications.length > 0 ? (
              <Link
                href={`${APPLICATIONS_REVIEW_PATH}?board=overview&listing=${id}`}
                className="inline-flex min-h-[44px] items-center text-sm text-action hover:underline"
              >
                {L.reviewOpenListing}
              </Link>
            ) : undefined
          }
        />
        <div className="mt-4" data-guide="applicants">
          <ApplicantPipeline
            applications={opportunity.applications}
            canWrite={canWrite}
            listingStatus={opportunity.status}
            prepared={prepared}
          />
        </div>

        {canWrite ? (
          <div className="mt-6 border-t border-ui-border pt-5">
            <h3 className="text-sm font-semibold text-ui-text">{L.addApplicant}</h3>
            {/* Only a published place takes people. A draft may not even have
                its permit route settled; the action refuses it as well. */}
            {!mayAttachPeople(opportunity.status) ? (
              <p className="mt-1 text-sm text-ui-muted">
                {opportunity.status === 'DRAFT' ? L.attachNeedsPublish : L.attachArchived}
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm text-ui-muted">{L.addApplicantHint}</p>
                {available.length === 0 ? (
                  <p className="mt-3 text-sm text-ui-muted">{L.addApplicantEmpty}</p>
                ) : (
                  <AddApplicantForm
                    opportunityId={id}
                    people={available.map((resident) => ({
                      id: resident.id,
                      name: residentOptionLabel(resident),
                    }))}
                  />
                )}
              </>
            )}
          </div>
        ) : null}
      </section>
    </PageShell>
  )
}
