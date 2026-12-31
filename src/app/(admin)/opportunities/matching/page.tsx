import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { SuggestedPeople } from '@/components/opportunities/SuggestedPeople'
import { SuggestedPlaces } from '@/components/prepared/SuggestedPlaces'
import { EmptyState, PageHeader, PageShell, SectionHeader } from '@/components/ui/Page'
import { SheetLink } from '@/components/ui/Sheet'
import { LIST_PAGE, ShowMore, shownRows } from '@/components/ui/ShowMore'
import { requirePermission } from '@/lib/auth'
import { BRAND } from '@/lib/config/brand'
import { resolveViewerIntegrationBoard } from '@/lib/config/integration-boards'
import { boardOpportunityKinds, isJobDeskKind, JOB_MATCHING_NAME } from '@/lib/config/opportunities'
import { TASK_MIX_TASK_LABELS } from '@/lib/config/task-mix'
import { listOpportunities } from '@/lib/data/opportunities'
import type { Wishes } from '@/lib/match/jobs'
import { ownPeoplePerPlace, peopleForPlace, peopleLooking } from '@/lib/opportunities/matching'
import { suggestionsFor } from '@/lib/prepared/load'
import { fitInWords } from '@/lib/prepared/places'
import { residentInitials, residentName } from '@/lib/utils/resident-name'

export const metadata: Metadata = { title: JOB_MATCHING_NAME }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ person?: string; place?: string; q?: string; show?: string }>
}

const PATH = '/opportunities/matching'
/** More than this nobody compares side by side. */
const PLACES_FOR_ONE = 10

const inWords = (wishes: Wishes) =>
  [...wishes.goalRoles, ...wishes.goalTasks.map((task) => TASK_MIX_TASK_LABELS[task])].join(' · ')

/** Who is looking for what is on offer: from the person, or from the place. */
export default async function JobMatchingPage({ searchParams }: Props) {
  const staff = await requirePermission('opportunities:write')
  const params = await searchParams
  const q = (params.q ?? '').trim()
  const shown = shownRows(params)

  const kinds = boardOpportunityKinds(resolveViewerIntegrationBoard('', staff))
  const [looking, { rows: open, total: openTotal }] = await Promise.all([
    peopleLooking(staff, q, params.place ? LIST_PAGE : shown),
    listOpportunities({ status: 'PUBLISHED', kinds }, staff, params.place ? LIST_PAGE : shown),
  ])
  const places = open.filter((place) => !place.takenAt)
  const place = params.place
    ? ((await listOpportunities({ status: 'PUBLISHED', id: params.place }, staff, 1)).rows[0] ??
      null)
    : null
  const [forPerson, forPlace, perPlace] = await Promise.all([
    params.person && !place
      ? suggestionsFor(staff, params.person, undefined, PLACES_FOR_ONE)
      : null,
    place ? peopleForPlace(staff, place, shown) : null,
    ownPeoplePerPlace(staff, places),
  ])
  const chosen = looking.people.find(({ person }) => person.id === params.person)?.person

  return (
    <PageShell>
      <PageHeader
        title={JOB_MATCHING_NAME}
        description="Verglichen wird, was jemand sucht, mit dem, was offen ist. Eine einfache Regel, keine künstliche Intelligenz."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section
          data-guide="jobmatch"
          className={`card ${params.person || place ? 'order-last lg:order-none' : ''}`}
        >
          <SectionHeader
            title={
              kinds.some(isJobDeskKind)
                ? `${BRAND.clientTermPlural} auf Stellensuche`
                : `${BRAND.clientTermPlural} und was sie gern machen`
            }
          />
          <form className="my-3 flex gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              aria-label="Person suchen"
              placeholder="Name oder Code"
              className="input flex-1"
            />
            <button type="submit" className="btn-outline">
              Suchen
            </button>
          </form>
          {looking.people.length === 0 ? (
            <p className="py-6 text-sm text-ui-muted">
              {q
                ? 'Niemand gefunden.'
                : 'Noch niemand hat im Profil angegeben, welche Arbeit gesucht wird. Sobald das jemand tut, steht es hier.'}
            </p>
          ) : (
            <ul className="-mx-2">
              {looking.people.map(({ person, wishes }) => (
                <li key={person.id}>
                  <Link
                    href={`${PATH}?${new URLSearchParams({ person: person.id, ...(q ? { q } : {}) })}`}
                    aria-current={person.id === params.person ? 'true' : undefined}
                    className={`flex min-h-[56px] items-center gap-3 rounded-lg px-2 py-2 transition-colors ${
                      person.id === params.person ? 'bg-action-soft' : 'hover:bg-ui-subtle'
                    }`}
                  >
                    <span className="avatar-sm shrink-0" aria-hidden="true">
                      {residentInitials(person)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium leading-snug text-ui-text">
                        {residentName(person)}
                      </span>
                      <span className="block truncate text-sm leading-snug text-ui-muted">
                        {inWords(wishes)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ShowMore
            path={PATH}
            params={params}
            shown={looking.people.length}
            total={looking.total}
          />
        </section>

        <section data-guide="jobmatch-places" className="card">
          {place && forPlace ? (
            <>
              <SectionHeader
                title={`Wer sucht so etwas wie «${place.title}»?`}
                description="Ihre eigenen zuerst, dann nach Namen. Es ist keine Rangliste."
                actions={
                  <Link
                    href={PATH}
                    className="inline-flex min-h-[44px] items-center text-sm text-action hover:underline"
                  >
                    Alle offenen Stellen
                  </Link>
                }
              />
              <div className="mt-4">
                {forPlace.people.length === 0 ? (
                  <EmptyState title="Zurzeit sucht niemand genau das." />
                ) : (
                  <SuggestedPeople
                    opportunityId={place.id}
                    people={forPlace.people.map(({ person, fit }) => ({
                      person,
                      ...fitInWords(fit),
                    }))}
                  />
                )}
                <ShowMore
                  path={PATH}
                  params={params}
                  shown={forPlace.people.length}
                  total={forPlace.total}
                />
              </div>
            </>
          ) : forPerson && params.person ? (
            <>
              <SectionHeader
                title={chosen ? `Passend für ${residentName(chosen)}` : 'Passende Stellen'}
                description="Ein Vorschlag erscheint bei der Person. Sie sagt Ja oder Nein."
              />
              <div className="mt-4">
                {forPerson.length === 0 ? (
                  <EmptyState title="Zurzeit ist nichts offen, das dazu passt." />
                ) : (
                  <SuggestedPlaces residentId={params.person} places={forPerson} />
                )}
              </div>
            </>
          ) : (
            <>
              <SectionHeader
                title="Offene Stellen und Einsätze"
                description="Wählen Sie links eine Person oder hier eine Stelle."
              />
              {places.length === 0 ? (
                <p className="py-6 text-sm text-ui-muted">Zurzeit ist nichts ausgeschrieben.</p>
              ) : (
                <div className="-mx-5 mt-3 divide-y divide-ui-border border-y border-ui-border">
                  {places.map((row) => {
                    const own = perPlace.get(row.id) ?? 0
                    return (
                      <SheetLink
                        key={row.id}
                        href={`${PATH}?place=${row.id}`}
                        title={row.title}
                        detail={row.organisation}
                        trailing={
                          own > 0 ? (
                            <span className="chip chip-success">Passt zu {own} von Ihren</span>
                          ) : undefined
                        }
                      />
                    )
                  })}
                </div>
              )}
              <ShowMore path={PATH} params={params} shown={open.length} total={openTotal} />
            </>
          )}
        </section>
      </div>
    </PageShell>
  )
}
