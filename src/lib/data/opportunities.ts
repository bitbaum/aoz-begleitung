/**
 * Opportunity queries. I/O only — the pipeline rules live in
 * `lib/opportunities/pipeline.ts` so they can be tested without a database.
 *
 * Listings and applications are separated by the viewer's world. Simulated
 * offers never enter a real board, queue, seat count or client payload.
 * The flag is independent of publication status and of the creating account.
 */

import { searchText } from '@/lib/search/text-search'
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'
import { db, directoryEntry, opportunity, opportunityApplication, resident } from '@/lib/db'
import { RESIDENT_NAME_SELECT } from '@/lib/utils/resident-name'
import {
  opportunityWorldFilter,
  opportunityIdInWorld,
  residentIdInWorld,
  type WorldViewer,
} from '@/lib/simulation/world'
import type {
  ApplicationStageId,
  OpportunityKindId,
  OpportunityStatusId,
} from '@/lib/config/opportunities'
import {
  isActiveStage,
  isOpenForNewPeople,
  maySeeContact,
  occupiesSeat,
  openSeats,
} from '@/lib/opportunities/pipeline'
import { AWAITING_GROUP_ID } from '@/lib/opportunities/review'
import {
  readableListing,
  type ListingTranslations,
  type TranslatableListing,
} from '@/lib/opportunities/translation'

/** Rows that reach the UI carry `displayName`, never a bare code. */
const APPLICATION_INCLUDE = {
  resident: { columns: RESIDENT_NAME_SELECT },
  supportedBy: { columns: { id: true, name: true } },
  learningRecord: { columns: { id: true } },
} as const

/**
 * The SQL form of `isAwaitingAnswer` — resident-raised, still INTERESTED, and
 * unclaimed. The predicate itself lives in `lib/jobcoach/queue.ts`; this is the
 * same three clauses expressed where the database can filter on them, and
 * `awaiting-answer-agrees.test.ts` holds the two to each other.
 */
/**
 * The SQL form of `clientAnswerPending` — a STAFF proposal still at INTERESTED
 * that the client has not answered. The opposite direction to
 * `awaitingAnswerFilter`: here the next move is the CLIENT's.
 */
export function clientAnswerPendingFilter() {
  return and(
    eq(opportunityApplication.createdBy, 'STAFF'),
    eq(opportunityApplication.stage, 'INTERESTED'),
    isNull(opportunityApplication.residentAnswer),
  )
}

/** How many proposals from the team this client has not answered. Drives the portal badge. */
export async function pendingProposalCount(residentId: string): Promise<number> {
  return db.$count(
    opportunityApplication,
    and(
      eq(opportunityApplication.residentId, residentId),
      clientAnswerPendingFilter(),
      // A place no longer on offer asks nothing of anybody. @see losesPlace
      inArray(
        opportunityApplication.opportunityId,
        db
          .select({ id: opportunity.id })
          .from(opportunity)
          .where(eq(opportunity.status, 'PUBLISHED')),
      ),
    ),
  )
}

export function awaitingAnswerFilter() {
  return and(
    eq(opportunityApplication.createdBy, 'RESIDENT'),
    eq(opportunityApplication.stage, 'INTERESTED'),
    isNull(opportunityApplication.supportedByUserId),
  )
}

export interface OpportunityListFilters {
  id?: string
  status?: OpportunityStatusId
  kind?: OpportunityKindId
  /**
   * The board's half of the domain. Separate from `kind` because they answer
   * different questions: `kinds` is "which work is mine", `kind` is "show me
   * only Praktika within it". Both may apply at once.
   */
  kinds?: readonly OpportunityKindId[]
  query?: string
  publishedOnly?: boolean
}

function listWhere(filters: OpportunityListFilters): SQL | undefined {
  const conditions: SQL[] = []
  if (filters.publishedOnly) {
    conditions.push(eq(opportunity.status, 'PUBLISHED'))
  } else if (filters.status) {
    conditions.push(eq(opportunity.status, filters.status))
  }
  if (filters.id) conditions.push(eq(opportunity.id, filters.id))
  if (filters.kind) {
    conditions.push(eq(opportunity.kind, filters.kind))
  }
  // An empty array would compile to invalid SQL, and it can only arise from a
  // caller asking for nothing — which is not the same request as "no filter".
  if (filters.kinds && filters.kinds.length > 0) {
    conditions.push(inArray(opportunity.kind, [...filters.kinds]))
  }
  return and(...conditions)
}

/**
 * Listings with the stages of everyone attached, so a caller can compute open
 * seats without a second query per row.
 */
export async function listOpportunities(
  filters: OpportunityListFilters,
  viewer: WorldViewer,
  limit: number,
) {
  const matching = and(listWhere(filters), opportunityWorldFilter(viewer))
  const order = [asc(opportunity.status), asc(opportunity.startsAt), desc(opportunity.updatedAt)]
  // Typed text narrows the filtered listings, typos and all: over their names
  // alone, and only the ones found are loaded.
  const found = filters.query?.trim()
    ? searchText(
        await db.query.opportunity.findMany({
          where: matching,
          columns: { id: true, title: true, organisation: true, location: true },
          orderBy: order,
        }),
        filters.query,
        [
          { name: 'title', get: (o) => o.title },
          { name: 'organisation', get: (o) => o.organisation },
          { name: 'location', get: (o) => o.location },
        ],
      ).map((o) => o.id)
    : null
  const ids = found?.slice(0, limit)
  const listings = await db.query.opportunity.findMany({
    where: ids ? inArray(opportunity.id, ids) : matching,
    with: {
      // `createdBy` and `supportedByUserId` ride along so the board can mark
      // the listings somebody is waiting on without a query per row.
      applications: {
        where: residentIdInWorld(viewer, opportunityApplication.residentId),
        columns: {
          id: true,
          // Selected even though every row here belongs to the listing being
          // fetched: `CareApplicationInput` requires it, so a row that reaches
          // the queue can always say WHICH thread it is about.
          opportunityId: true,
          stage: true,
          createdBy: true,
          supportedByUserId: true,
        },
      },
    },
    orderBy: order,
    limit,
  })
  return {
    // Best match first, as the search ranked them.
    rows: ids ? listings.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : listings,
    total: found ? found.length : await db.$count(opportunity, matching),
  }
}

export async function getOpportunityDetail(id: string, viewer: WorldViewer) {
  const row = await db.query.opportunity.findFirst({
    where: and(eq(opportunity.id, id), opportunityWorldFilter(viewer)),
    with: {
      applications: {
        where: residentIdInWorld(viewer, opportunityApplication.residentId),
        with: APPLICATION_INCLUDE,
        orderBy: [desc(opportunityApplication.stageChangedAt)],
      },
      directoryEntry: { columns: { id: true, name: true, town: true } },
    },
  })
  return row ?? null
}

/**
 * The directory entries a listing may be linked to, by name: the active ones,
 * plus the one it already points at even if archived since — otherwise
 * opening the edit form would silently unlink it on the next save.
 */
export async function directoryEntryOptions(currentId?: string | null) {
  return db.query.directoryEntry.findMany({
    where: currentId
      ? or(eq(directoryEntry.active, true), eq(directoryEntry.id, currentId))
      : eq(directoryEntry.active, true),
    columns: { id: true, name: true, town: true },
    orderBy: [asc(directoryEntry.name)],
  })
}

/** Whether a directory entry with this id exists (the save's half of validation). */
export async function directoryEntryExists(id: string): Promise<boolean> {
  const row = await db.query.directoryEntry.findFirst({
    where: eq(directoryEntry.id, id),
    columns: { id: true },
  })
  return row !== undefined
}

/**
 * The five numbers the board leads with.
 *
 * `activePeople` and `openThreads` count APPLICATIONS, not listings, because
 * "how many places exist" is not the question a coach opens this page with —
 * "who is mid-flight and who is waiting on me" is.
 */
export async function opportunityStats(viewer: WorldViewer, kinds?: readonly OpportunityKindId[]) {
  // The tiles must describe the list underneath them. Once the board opens on
  // the coach's own half, unscoped totals would report the Freiwilligenarbeit coordinator's waiting people
  // above the Jobcoach's listings — a number that is true of nothing on the screen.
  const scoped = and(
    opportunityWorldFilter(viewer),
    kinds && kinds.length > 0 ? inArray(opportunity.kind, [...kinds]) : undefined,
  )

  const listingsIn = (extra?: SQL) => and(scoped, extra)

  // Applications reach `kind` only through their listing, so they scope by
  // membership rather than by a column of their own.
  const applicationsOn = (extra: SQL | undefined): SQL | undefined =>
    and(
      extra,
      residentIdInWorld(viewer, opportunityApplication.residentId),
      inArray(
        opportunityApplication.opportunityId,
        db.select({ id: opportunity.id }).from(opportunity).where(scoped),
      ),
    )

  const [total, published, drafts, activePeople, openThreads, awaitingAnswer] = await Promise.all([
    db.$count(opportunity, listingsIn()),
    db.$count(opportunity, listingsIn(eq(opportunity.status, 'PUBLISHED'))),
    db.$count(opportunity, listingsIn(eq(opportunity.status, 'DRAFT'))),
    db.$count(opportunityApplication, applicationsOn(eq(opportunityApplication.stage, 'STARTED'))),
    db.$count(
      opportunityApplication,
      applicationsOn(
        inArray(opportunityApplication.stage, ['INTERESTED', 'APPLIED', 'INTERVIEW', 'ACCEPTED']),
      ),
    ),
    // The SQL twin of `isAwaitingAnswer`. Kept beside the other counts rather
    // than derived in a page, so "somebody is waiting on a person" is a number
    // this board leads with instead of a state you have to notice.
    db.$count(opportunityApplication, applicationsOn(awaitingAnswerFilter())),
  ])

  return { total, published, drafts, activePeople, openThreads, awaitingAnswer }
}

/**
 * Residents who could still be added to this listing.
 *
 * Excludes anyone already attached — the pair is unique in the database, so
 * offering them again would produce a constraint error at the one moment a
 * coach is trying to record something real.
 */
/**
 * Every application on one board's listings — the review page's rows.
 *
 * Scoped by the LISTING's kind (an application has no kind of its own), so a
 * Jobcoach reviews the job half and the Freiwilligenarbeit coordinator the
 * volunteering half, exactly as each board shows them. The listing comes along
 * with its status, because what a row may do next depends on it.
 */
export async function listApplicationsForReview(filters: {
  kinds: readonly OpportunityKindId[]
  opportunityId?: string
  viewer: WorldViewer
  /** How many rows of each group; the totals say how many there are. */
  perGroup: number
}) {
  // An empty kinds list would compile to invalid SQL, and means "nothing".
  if (filters.kinds.length === 0) return { rows: [], totals: new Map<string, number>() }
  // The group a row is reviewed in: `groupApplicationsForReview` as SQL.
  const group = sql<string>`case when ${awaitingAnswerFilter()} then ${AWAITING_GROUP_ID} else ${opportunityApplication.stage}::text end`
  const ranked = db
    .select({
      id: opportunityApplication.id,
      group: group.as('review_group'),
      place:
        sql<number>`row_number() over (partition by ${group} order by case when ${awaitingAnswerFilter()} then ${opportunityApplication.createdAt} end asc nulls last, ${opportunityApplication.stageChangedAt} desc)`
          .mapWith(Number)
          .as('place'),
      total: sql<number>`count(*) over (partition by ${group})`.mapWith(Number).as('total'),
    })
    .from(opportunityApplication)
    .where(
      and(
        inArray(
          opportunityApplication.opportunityId,
          db
            .select({ id: opportunity.id })
            .from(opportunity)
            .where(
              and(
                inArray(opportunity.kind, [...filters.kinds]),
                opportunityWorldFilter(filters.viewer),
              ),
            ),
        ),
        filters.opportunityId
          ? eq(opportunityApplication.opportunityId, filters.opportunityId)
          : undefined,
        residentIdInWorld(filters.viewer, opportunityApplication.residentId),
      ),
    )
    .as('ranked')
  const shown = await db.select().from(ranked).where(lte(ranked.place, filters.perGroup))
  const rows = await db.query.opportunityApplication.findMany({
    where: inArray(
      opportunityApplication.id,
      shown.map((row) => row.id),
    ),
    with: {
      ...APPLICATION_INCLUDE,
      opportunity: { columns: { id: true, title: true, status: true, organisation: true } },
    },
    orderBy: [desc(opportunityApplication.stageChangedAt)],
  })
  return { rows, totals: new Map(shown.map((row) => [row.group, row.total])) }
}

/**
 * The places a coach may propose to ONE person from their dossier: published
 * (the only status `addApplicant` accepts), on the viewer's half of the
 * domain, and not already in a thread with this person.
 */
export async function openPlacesFor(
  residentId: string,
  kinds: readonly OpportunityKindId[],
  viewer: WorldViewer,
) {
  if (kinds.length === 0) return []
  const attached = await db.query.opportunityApplication.findMany({
    where: eq(opportunityApplication.residentId, residentId),
    columns: { opportunityId: true },
  })
  const attachedIds = attached.map((row) => row.opportunityId)
  return db.query.opportunity.findMany({
    where: and(
      eq(opportunity.status, 'PUBLISHED'),
      opportunityWorldFilter(viewer),
      inArray(opportunity.kind, [...kinds]),
      ...(attachedIds.length ? [notInArray(opportunity.id, attachedIds)] : []),
    ),
    columns: {
      id: true,
      title: true,
      organisation: true,
      taskMix: true,
      germanLevel: true,
      hoursPerWeek: true,
    },
    orderBy: [asc(opportunity.title)],
  })
}

/** More than this nobody scrolls through; a listing's own page shows its people. */
const LISTING_OPTIONS = 300

/** The listings a review can be narrowed to — id and title, nothing else. */
export async function listingsForReview(
  kinds: readonly OpportunityKindId[],
  viewer: WorldViewer,
  chosen: string,
) {
  if (kinds.length === 0) return []
  return db.query.opportunity.findMany({
    where: and(inArray(opportunity.kind, [...kinds]), opportunityWorldFilter(viewer)),
    columns: { id: true, title: true, status: true },
    // The one already chosen first, so it is among them however many there are.
    orderBy: [sql`${opportunity.id} = ${chosen} desc`, asc(opportunity.title)],
    limit: LISTING_OPTIONS,
  })
}

export type ReviewApplicationRow = Awaited<
  ReturnType<typeof listApplicationsForReview>
>['rows'][number]

export async function getApplication(id: string, viewer: WorldViewer = {}) {
  const row = await db.query.opportunityApplication.findFirst({
    where: and(
      eq(opportunityApplication.id, id),
      residentIdInWorld(viewer, opportunityApplication.residentId),
      opportunityIdInWorld(viewer, opportunityApplication.opportunityId),
    ),
    with: { ...APPLICATION_INCLUDE, opportunity: true },
  })
  return row ?? null
}

/** Everything a resident is currently attached to — used by their dossier. */
export async function listApplicationsForResident(residentId: string, viewer: WorldViewer = {}) {
  return db.query.opportunityApplication.findMany({
    where: and(
      eq(opportunityApplication.residentId, residentId),
      opportunityIdInWorld(viewer, opportunityApplication.opportunityId),
    ),
    with: { opportunity: true },
    orderBy: [desc(opportunityApplication.stageChangedAt)],
  })
}

/**
 * What ONE resident may see: the places on offer, and their own threads.
 *
 * The seat count is folded in here and the `applications` rows are dropped
 * before returning, deliberately. A resident needs to know whether a place is
 * still free; they have no business knowing WHO is in it. Returning the rows
 * and "just not rendering them" is the same mistake as selecting a password
 * hash and not printing it — the payload is the leak, not the JSX.
 */
/**
 * One listing as this reader should see it.
 *
 * Resolved here rather than in the page, and the `translations` bag is dropped
 * on the way out. A reader needs the language they chose; shipping five
 * languages of every listing to a phone on a shared connection is the same
 * mistake as shipping the applicant rows, in a cheaper currency.
 *
 * The German original rides along ONLY when the text shown is not it, so the
 * card can offer it without ever carrying the same string twice.
 */
function localise<T extends TranslatableListing & { translations?: unknown }>(
  listing: T,
  locale: string,
) {
  const readable = readableListing(
    listing,
    (listing.translations ?? null) as ListingTranslations | null,
    locale,
  )
  const { translations: _dropped, ...rest } = listing

  return {
    ...rest,
    title: readable.title,
    description: readable.description,
    requirementNote: readable.requirementNote,
    schedule: readable.schedule,
    typicalDay: readable.typicalDay ?? null,
    machineTranslated: readable.machineTranslated,
    original: readable.machineTranslated
      ? { title: listing.title, description: listing.description }
      : null,
  }
}

export async function residentOpportunityBoard(
  residentId: string,
  locale: string = 'de',
  options: {
    /**
     * Keep the organisation's contact on OPEN listings. Only for a client who
     * chose to search on their own (`mayApplyDirectly`); everyone else gets
     * contact after acceptance, as before.
     */
    withOpenContact?: boolean
  } = {},
) {
  // Seats are counted in this client's own world: a simulated client's
  // applications never fill a seat on the real board, nor the reverse.
  const self = await db.query.resident.findFirst({
    where: eq(resident.id, residentId),
    columns: { isSimulated: true },
  })
  const world: WorldViewer = { isSimulated: self?.isSimulated === true }
  const [mine, published] = await Promise.all([
    db.query.opportunityApplication.findMany({
      where: and(
        eq(opportunityApplication.residentId, residentId),
        opportunityIdInWorld(world, opportunityApplication.opportunityId),
      ),
      // Who is looking after it: the name the client may ask for.
      with: { opportunity: true, supportedBy: { columns: { name: true } } },
      orderBy: [desc(opportunityApplication.stageChangedAt)],
    }),
    db.query.opportunity.findMany({
      where: and(eq(opportunity.status, 'PUBLISHED'), opportunityWorldFilter(world)),
      with: {
        applications: {
          where: residentIdInWorld(world, opportunityApplication.residentId),
          columns: { stage: true },
        },
      },
      orderBy: [asc(opportunity.startsAt), desc(opportunity.updatedAt)],
    }),
  ])

  // Contact details are stripped from the rows themselves, not hidden in the
  // JSX. `with: { opportunity: true }` selects every column, so before this the
  // board shipped an organisation's direct line to anyone who had pressed
  // "Ich habe Interesse". @see lib/opportunities/pipeline.ts
  const myThreads = mine.map(({ opportunity: listing, ...application }) => {
    const visible = maySeeContact(application.stage)
      ? listing
      : { ...listing, contactName: null, contactEmail: null, contactPhone: null, website: null }
    return { ...application, opportunity: localise(visible, locale) }
  })

  const attached = new Set(mine.map((application) => application.opportunityId))

  // George's rule (2026-12-07): a listing stays on the open board until it is
  // TAKEN — every stated seat held, or marked taken by staff — and then leaves
  // it. It used to stay, marked «voll», which showed people a place they could
  // not have. Whoever is already attached keeps it above, under their threads.
  const available = published.filter((row) =>
    isOpenForNewPeople(
      row,
      row.applications.map((a) => a.stage as ApplicationStageId),
    ),
  )

  const open = available
    .filter((opportunityRow) => !attached.has(opportunityRow.id))
    .map(({ applications, ...opportunityRow }) => ({
      ...opportunityRow,
      seatsLeft: openSeats(
        opportunityRow,
        applications.map((a) => a.stage as ApplicationStageId),
      ),
    }))
    // Nobody on the open board has been accepted onto anything, so by default
    // nobody there gets a contact address. The exception is a client who chose
    // to apply on their own — they asked for exactly this.
    .map(({ contactName, contactEmail, contactPhone, website, ...listing }) =>
      localise(
        options.withOpenContact
          ? { ...listing, contactName, contactEmail, contactPhone, website }
          : {
              ...listing,
              contactName: null,
              contactEmail: null,
              contactPhone: null,
              website: null,
            },
        locale,
      ),
    )

  // How many places are on offer at all, including the ones this client is
  // already attached to. An empty «Offene Plätze» list must not say «kein
  // Platz ausgeschrieben» when the only listing is the client's own thread.
  // Taken places are not on offer, so they do not count.
  const onOffer = new Set([...available.map((row) => row.id), ...attached])
  return {
    mine: myThreads,
    open,
    publishedTotal: published.filter((row) => onOffer.has(row.id)).length,
  }
}

export type ResidentOpportunityBoard = Awaited<ReturnType<typeof residentOpportunityBoard>>
export type ResidentApplicationRow = ResidentOpportunityBoard['mine'][number]
export type ResidentOpenRow = ResidentOpportunityBoard['open'][number]

export type OpportunityListRow = Awaited<ReturnType<typeof listOpportunities>>['rows'][number]
export type OpportunityDetail = NonNullable<Awaited<ReturnType<typeof getOpportunityDetail>>>
export type ApplicationRow = OpportunityDetail['applications'][number]

/** Stage helpers re-exported so pages import one module, not two. */
export function seatStages(
  applications: readonly { stage: ApplicationStageId }[],
): ApplicationStageId[] {
  return applications.map((a) => a.stage)
}

export function countActive(applications: readonly { stage: ApplicationStageId }[]): number {
  return applications.filter((a) => isActiveStage(a.stage)).length
}

export function countHoldingSeat(applications: readonly { stage: ApplicationStageId }[]): number {
  return applications.filter((a) => occupiesSeat(a.stage)).length
}
