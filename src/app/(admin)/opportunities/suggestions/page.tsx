import type { Metadata } from 'next'
import Link from 'next/link'
import { LeadList } from '@/components/opportunities/LeadList'
import { PasteLeads } from '@/components/opportunities/PasteLeads'
import { EmptyState, PageHeader, PageShell, SectionHeader } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { setListingTaken } from '@/lib/actions/board'
import { requirePermission } from '@/lib/auth'
import { OPPORTUNITY_STAFF_NAME } from '@/lib/config/opportunities'
import { REGION } from '@/lib/config/regions'
import { goneListings, leadQueue } from '@/lib/leads/queue'
import { pastingUsesAI } from '@/lib/leads/read-pasted'

export const metadata: Metadata = { title: 'Neue Stellen' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ show?: string }>
}

const PATH = '/opportunities/suggestions'

/** Jobs found elsewhere, for the coach to say yes to. */
export default async function SuggestedJobsPage({ searchParams }: Props) {
  const staff = await requirePermission('opportunities:write')
  const params = await searchParams
  const [{ rows, total, suiting }, gone] = await Promise.all([
    leadQueue(staff, shownRows(params)),
    goneListings(staff),
  ])
  const sources = REGION.jobSources.map(({ employer }) => employer).join(', ')

  return (
    <PageShell>
      <PageHeader
        title="Neue Stellen"
        description="Ein Klick, und die Stelle steht im Portal. Wer so etwas sucht, bekommt Bescheid."
        backHref="/opportunities"
        backLabel={OPPORTUNITY_STAFF_NAME}
      />

      {gone.length > 0 ? (
        <section className="card">
          <SectionHeader
            title="Nicht mehr ausgeschrieben"
            description="Der Betrieb hat diese Inserate entfernt. Im Portal stehen sie noch."
          />
          <ul className="mt-3 divide-y divide-ui-border">
            {gone.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link
                  href={`/opportunities/${row.id}`}
                  className="inline-flex min-h-[44px] items-center font-medium text-ui-text hover:text-action"
                >
                  {row.title}
                </Link>
                <form action={setListingTaken.bind(null, row.id, true)}>
                  <button type="submit" className="btn-outline">
                    Aus dem Portal nehmen
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card" data-guide="leads">
        <SectionHeader
          title={
            suiting > 0 ? 'Zuerst, was Ihre Leute suchen' : `${total} Stellen zur Auswahl`
          }
          description={sources ? `Jeden Tag neu gelesen: ${sources}.` : undefined}
        />
        <div className="mt-4">
          {rows.length === 0 ? (
            <EmptyState
              title="Zurzeit nichts Neues"
              description="Fügen Sie unten die E-Mail einer Stellenbörse ein. Alle Stellen darin erscheinen dann hier."
            />
          ) : (
            <LeadList leads={rows} usualRoute={REGION.usualWorkRoute} />
          )}
        </div>
        <ShowMore path={PATH} params={params} shown={rows.length} total={total} />
      </section>

      <section className="card">
        <SectionHeader
          title="Aus einer E-Mail übernehmen"
          description="Viele Stellenbörsen schicken auf Wunsch jeden Tag eine E-Mail mit neuen Stellen. Kopieren Sie den ganzen Text hierher."
        />
        <PasteLeads usesAI={pastingUsesAI()} />
      </section>
    </PageShell>
  )
}
