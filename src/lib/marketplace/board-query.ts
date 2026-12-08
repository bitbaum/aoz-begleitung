/**
 * The portal board as a query: listkit holds the URL filter state (nature,
 * kind, category, reach, free only), searchkit the typo-tolerant text search.
 * Newest first. Pure, so the page and the tests share one implementation.
 *
 * Only ever applied to posts the reader may already see
 * (`residentCanSeePost`): filtering narrows an authorised list, never widens it.
 */
import {
  isNarrowed,
  matches,
  parseQuery,
  writeQuery,
  type ListQuery,
  type ListSpec,
  type ParamsLike,
} from '@bitbaum/listkit'
import { searchText } from '@/lib/search/text-search'
import {
  MARKETPLACE_CATEGORY_VALUES,
  MARKETPLACE_KIND_VALUES,
  MARKETPLACE_NATURES,
  MARKETPLACE_REACH_VALUES,
  isFreePost,
  natureOfKind,
} from '@/lib/config/marketplace'
import type { MarketplacePostKind, MarketplaceReach } from '@/lib/db'

export interface BoardPost {
  title: string
  description: string
  swapWish: string | null
  kind: MarketplacePostKind
  category: string
  reach: MarketplaceReach
  priceChf: number | null
  createdAt: Date
}

export const BOARD_KEYS = {
  nature: 'nature',
  kind: 'kind',
  category: 'category',
  reach: 'reach',
  free: 'free',
} as const

export const BOARD_SPEC: ListSpec<BoardPost> = {
  facets: [
    {
      key: BOARD_KEYS.nature,
      kind: 'one',
      value: (post) => natureOfKind(post.kind),
      options: MARKETPLACE_NATURES,
    },
    {
      key: BOARD_KEYS.kind,
      kind: 'one',
      value: (post) => post.kind,
      options: MARKETPLACE_KIND_VALUES,
    },
    {
      key: BOARD_KEYS.category,
      kind: 'one',
      value: (post) => post.category,
      options: MARKETPLACE_CATEGORY_VALUES,
    },
    {
      key: BOARD_KEYS.reach,
      kind: 'one',
      value: (post) => post.reach,
      options: MARKETPLACE_REACH_VALUES,
    },
    { key: BOARD_KEYS.free, kind: 'flag', value: (post) => isFreePost(post) },
  ],
  sorts: [{ key: 'newest', by: [(post) => post.createdAt.getTime()] }],
  defaultSort: 'newest',
  defaultDir: 'desc',
  defaultPageSize: 200,
}

export function parseBoardQuery(params: ParamsLike): ListQuery {
  return parseQuery(params, BOARD_SPEC)
}

export function boardIsNarrowed(query: ListQuery): boolean {
  return isNarrowed(query)
}

/** The board URL with one facet changed (or cleared with `null`), keeping the rest. */
export function boardHref(
  params: ParamsLike,
  query: ListQuery,
  key: string,
  value: string | null,
): string {
  const facets = { ...query.facets }
  if (value === null) delete facets[key]
  else facets[key] = [value]
  const next: ListQuery = { ...query, facets, page: 1 }
  const search = writeQuery(params, next, BOARD_SPEC, query).toString()
  return search ? `/portal/marketplace?${search}` : '/portal/marketplace'
}

/** Facets, then text search, then newest first. */
export function applyBoardQuery<T extends BoardPost>(posts: readonly T[], query: ListQuery): T[] {
  const filtered = matches(posts, BOARD_SPEC, { ...query, q: '' })
  const found = searchText(filtered, query.q, [
    { name: 'title', get: (post) => post.title },
    { name: 'description', get: (post) => post.description },
    { name: 'swapWish', get: (post) => post.swapWish ?? '' },
  ])
  return [...found].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
}
