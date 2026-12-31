import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { EligibilityChip, EligibilityNote } from '@/components/portal/EligibilityNote'
import { ListingTaskMix } from '@/components/portal/ListingTaskMix'
import { logAppliedOnBoard } from '@/lib/actions/board'
import { expressInterest } from '@/lib/actions/opportunities'
import { permitStatement, type OpportunityKindId } from '@/lib/config/opportunities'
import { readProgramme, type ProgrammeId } from '@/lib/config/programmes'
import type { EligibilityLabelId } from '@/lib/config/work-permits'
import type { residentOpportunityBoard } from '@/lib/data/opportunities'
import type { Translator } from '@/lib/i18n'
import type { Fit } from '@/lib/match/jobs'
import { WhyItFits } from './WhyItFits'
import {
  opportunityKindLabel,
  permitStatementLabel,
  programmeLabel,
} from '@/lib/i18n/opportunity-labels'

type OpenListing = Awaited<ReturnType<typeof residentOpportunityBoard>>['open'][number]

/** One open position, short enough to scan, with the way to say «interested». */
export function OpenListingCard({
  opportunity,
  label,
  hasLetter,
  applyDirectly,
  fit = null,
  t,
}: {
  opportunity: OpenListing
  /** What usually applies with the reader's permit. */
  label: EligibilityLabelId
  /** Whether a permit is on file; without one the listing's own words show. */
  hasLetter: boolean
  applyDirectly: boolean
  /** Why it suits the reader; null when it meets no wish they stated. */
  fit?: Fit | null
  t: Translator
}) {
  // Read WITH the kind: a work listing at the NONE default is "not yet
  // settled", never "Keine Bewilligung nötig".
  const permit = permitStatement(opportunity.kind, opportunity.permitRequirement)
  const programme = readProgramme(opportunity.programme) as ProgrammeId | null
  const contact = [opportunity.contactName, opportunity.contactPhone, opportunity.contactEmail]
    .filter(Boolean)
    .join(' · ')

  return (
    <li data-guide="offer" className="card">
      <p className="eyebrow">
        {opportunityKindLabel(t, opportunity.kind as OpportunityKindId)}
        {programme ? ` · ${programmeLabel(t, programme)}` : ''}
      </p>
      <p className="font-medium text-ui-text mt-1">{opportunity.title}</p>
      <p className="text-sm text-ui-muted mt-1">
        {opportunity.organisation}
        {opportunity.location ? ` · ${opportunity.location}` : ''}
        {opportunity.machineTranslated ? ` · ${t('opportunities.machineTranslated')}` : ''}
      </p>
      <p className="mt-2 text-sm text-ui-text">
        {[
          opportunity.germanLevel
            ? `${t('opportunities.germanLevel')} ${opportunity.germanLevel}`
            : null,
          opportunity.hoursPerWeek
            ? `${opportunity.hoursPerWeek} ${t('opportunities.perWeek')}`
            : null,
          opportunity.schedule,
          // null seats means the listing never stated a number, and
          // that is not the same fact as "no seats left". A taken
          // place is not on this board at all.
          opportunity.seatsLeft === null
            ? null
            : `${t('opportunities.seatsFree')} ${opportunity.seatsLeft}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>

      {fit ? <WhyItFits fit={fit} t={t} /> : null}

      {/* ONE statement about permits: with a permit on file, what usually
          applies with it; without, what the listing itself says. Never
          machine-translated. @see lib/opportunities/translation.ts */}
      <p className="mt-2">
        <EligibilityChip
          t={t}
          label={label}
          statement={
            hasLetter
              ? null
              : {
                  text: permitStatementLabel(t, opportunity.kind, opportunity.permitRequirement),
                  className: permit.badge,
                }
          }
        />
      </p>

      {/* The description decides whether to read on, so it stays
          in view; tasks, permit and the original text are one tap
          away, before the button and not after a trial. */}
      <p className="written text-sm text-ui-text mt-2 leading-relaxed">{opportunity.description}</p>

      <details className="mt-1">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-action">
          {t('opportunities.showDetails')}
        </summary>
        <ListingTaskMix t={t} taskMix={opportunity.taskMix} typicalDay={opportunity.typicalDay} />

        {/* Said, not implied. The reader is the person best placed to
          judge whether a machine translation is good enough here,
          and they can only do that if they know it is one — the
          same honesty the language picker already applies to the
          interface itself. */}
        {opportunity.machineTranslated && opportunity.original ? (
          <details className="mt-2">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-xs text-ui-muted">
              {t('opportunities.machineTranslated')} · {t('opportunities.showOriginal')}
            </summary>
            <div className="mt-2 tile p-3">
              <p className="eyebrow">{t('opportunities.originalTitle')}</p>
              {/* lang + dir so a screen reader switches voice, and so
                German inside an RTL card is not laid out backwards. */}
              <p lang={STAFF_LANGUAGE} dir="ltr" className="mt-1 text-sm font-medium text-ui-text">
                {opportunity.original.title}
              </p>
              <p
                lang={STAFF_LANGUAGE}
                dir="ltr"
                className="mt-1 text-sm leading-relaxed text-ui-text"
              >
                {opportunity.original.description}
              </p>
            </div>
          </details>
        ) : null}

        <EligibilityNote t={t} />
      </details>

      {/* Only for a client who chose to search on their own. */}
      {applyDirectly && (contact || opportunity.website) ? (
        <div className="mt-3 tile p-3">
          <p className="eyebrow">{t('board.applyDirectTitle')}</p>
          <p className="mt-1 text-xs text-ui-muted">{t('board.applyDirectHint')}</p>
          {contact ? <p className="mt-1 text-sm text-ui-text">{contact}</p> : null}
          {opportunity.website ? (
            <a
              href={opportunity.website}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="mt-1 inline-flex min-h-[44px] items-center text-sm text-action hover:underline"
            >
              {t('board.website')}
            </a>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <form action={expressInterest} data-guide="offer-answer">
          <input type="hidden" name="opportunityId" value={opportunity.id} />
          <button type="submit" className="btn-primary">
            {t('opportunities.express')}
          </button>
        </form>
        {applyDirectly ? (
          <form action={logAppliedOnBoard}>
            <input type="hidden" name="opportunityId" value={opportunity.id} />
            <button type="submit" className="btn-outline">
              {t('board.iApplied')}
            </button>
          </form>
        ) : null}
      </div>
    </li>
  )
}
