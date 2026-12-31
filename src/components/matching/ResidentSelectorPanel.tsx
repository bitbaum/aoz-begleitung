import Link from '@/components/ui/Link'
import { ShowMore } from '@/components/ui/ShowMore'
import type { PeoplePage } from '@/lib/matching/people-list'
import {
  AGE_RANGE_LABELS,
  LANGUAGE_LABELS,
  EMPTY_STATE_LABELS,
  MATCHING_LABELS,
  getLabel,
} from '@/lib/constants'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { residentInitials, residentName, type NamedResident } from '@/lib/utils/resident-name'

interface Props {
  /** People without a room; with a search, those it found. */
  unplaced: PeoplePage
  totalUnplaced: number
  /** People who live somewhere: to see whether another room would suit them better. */
  placed: PeoplePage
  /** Nobody is recorded at all yet. */
  nobodyYet: boolean
  params: { resident?: string; unit?: string; new?: string; q?: string }
}

export function ResidentSelectorPanel({
  unplaced,
  totalUnplaced,
  placed,
  nobodyYet,
  params,
}: Props) {
  return (
    <div className="card">
      <h2 className="text-lg font-semibold text-ui-text mb-4">
        {MATCHING_LABELS.unplacedResidents} (
        {unplaced.found === totalUnplaced ? totalUnplaced : `${unplaced.found}/${totalUnplaced}`})
      </h2>

      <form className="mb-3">
        <div className="flex gap-2">
          <input
            type="search"
            name="q"
            defaultValue={params.q || ''}
            placeholder={MATCHING_LABELS.searchPlaceholder}
            aria-label={MATCHING_LABELS.searchPlaceholder}
            className="input flex-1"
          />
          <button type="submit" className="btn-outline text-sm min-h-[44px]">
            {MATCHING_LABELS.search}
          </button>
        </div>
        {params.resident && <input type="hidden" name="resident" value={params.resident} />}
        {params.unit && <input type="hidden" name="unit" value={params.unit} />}
        {params.new && <input type="hidden" name="new" value={params.new} />}
      </form>

      {unplaced.people.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-ui-muted">
            {nobodyYet
              ? EMPTY_STATE_LABELS.noResidentsAtAll
              : params.q
                ? MATCHING_LABELS.noResidentsFound
                : EMPTY_STATE_LABELS.allResidentsPlaced}
          </p>
          {nobodyYet && (
            <Link href="/residents/new" className="btn-outline mt-4 inline-block">
              {EMPTY_STATE_LABELS.createResident}
            </Link>
          )}
        </div>
      ) : (
        /* Labelled region: the panel shows unplaced *and* placed residents, and
           they mean different things — a screen-reader user (and a test) needs
           to be able to tell which list a resident is in. */
        <section aria-label={MATCHING_LABELS.unplacedResidents} className="-mx-2">
          {unplaced.people.map((resident) => (
            <PersonChoice
              key={resident.id}
              person={resident}
              selected={params.resident === resident.id}
              detail={[
                getLabel(AGE_RANGE_LABELS, resident.ageRange),
                (resident.languages ?? [])
                  .slice(0, DISPLAY_LIMITS.languagePreview)
                  .map((l) => getLabel(LANGUAGE_LABELS, l))
                  .join(', '),
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </section>
      )}
      <ShowMore
        path="/matching"
        params={params}
        shown={unplaced.people.length}
        total={unplaced.found}
      />

      {/* Placed residents section */}
      {placed.people.length > 0 && (
        // A search that only finds somebody with a room opens their list.
        <details
          open={!!params.q && unplaced.people.length === 0}
          className="mt-4 border-t border-ui-border pt-2"
        >
          <summary className="flex min-h-[44px] cursor-pointer list-none flex-col justify-center [&::-webkit-details-marker]:hidden">
            <span className="font-medium text-action">
              {MATCHING_LABELS.placedResidents} ({placed.found})
            </span>
            <span className="text-xs text-ui-muted">
              {placed.found > placed.people.length
                ? MATCHING_LABELS.selectForAnalysisSearch(placed.people.length)
                : MATCHING_LABELS.selectForAnalysis}
            </span>
          </summary>
          <section aria-label={MATCHING_LABELS.placedResidents} className="-mx-2">
            {placed.people.map((resident) => (
              <PersonChoice
                key={resident.id}
                person={resident}
                selected={params.resident === resident.id}
                detail={resident.homeCode ?? MATCHING_LABELS.placed}
              />
            ))}
          </section>
        </details>
      )}
    </div>
  )
}

/** One person to look for a home for. The whole row is the choice. */
function PersonChoice({
  person,
  detail,
  selected,
}: {
  person: NamedResident & { id: string }
  detail: string
  selected: boolean
}) {
  return (
    <Link
      href={`/matching?resident=${person.id}`}
      aria-current={selected ? 'true' : undefined}
      className={`flex min-h-[56px] items-center gap-3 rounded-lg px-2 py-2 transition-colors ${
        selected ? 'bg-action-soft' : 'hover:bg-ui-subtle'
      }`}
    >
      <span className="avatar-sm shrink-0" aria-hidden="true">
        {residentInitials(person)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium leading-snug text-ui-text">{residentName(person)}</span>{' '}
        <span className="block text-sm leading-snug text-ui-muted">{detail}</span>
      </span>
      <span className="shrink-0 text-sm font-medium text-action">
        {selected ? MATCHING_LABELS.selected : MATCHING_LABELS.findUnitAction}
      </span>
    </Link>
  )
}
