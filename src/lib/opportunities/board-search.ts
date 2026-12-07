import { searchText } from '@/lib/search/text-search'

/** The fields of an open listing a client can find it by. */
export interface SearchableListing {
  title: string
  organisation: string | null
  location: string | null
  description: string | null
  /** The German original, present only when the text shown was translated. */
  original?: { title: string; description: string | null } | null
}

/** Longest query accepted from the URL; anything longer is not a search. */
export const BOARD_QUERY_MAX = 100

/** The query as typed, trimmed and bounded — empty means "no search". */
export function boardQuery(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  return (value ?? '').trim().slice(0, BOARD_QUERY_MAX)
}

/**
 * Narrow the client's open board by what they typed, typos and all.
 *
 * The board arrives already translated into the reader's language, so a
 * Ukrainian reader types Ukrainian. The German original is searched too: the
 * person may know the German word from a sign or from the coach ("Küche",
 * "Pflege"), and a listing must not vanish because the reader typed the word
 * that is actually on the workplace's door.
 *
 * Only ever called with rows the client may already see — search narrows the
 * board, it never widens it.
 */
export function searchOpenBoard<T extends SearchableListing>(
  listings: readonly T[],
  query: string,
): readonly T[] {
  return searchText(listings, query, [
    { name: 'title', get: (listing) => listing.title },
    { name: 'organisation', get: (listing) => listing.organisation },
    { name: 'location', get: (listing) => listing.location },
    { name: 'description', get: (listing) => listing.description },
    { name: 'originalTitle', get: (listing) => listing.original?.title },
    { name: 'originalDescription', get: (listing) => listing.original?.description },
  ])
}
