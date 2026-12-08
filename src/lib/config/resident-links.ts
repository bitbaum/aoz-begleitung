/**
 * Who lives / moves together — the kinds of link staff record between two
 * residents. A small text-coded set (stored as text on ResidentLink, no
 * enum), so adding a kind is one line here and one label.
 * @see lib/housing-ops/resident-links.ts
 */
export const RESIDENT_LINK_KINDS = ['PARTNER', 'FAMILY'] as const

export type ResidentLinkKindId = (typeof RESIDENT_LINK_KINDS)[number]

export function isResidentLinkKind(value: unknown): value is ResidentLinkKindId {
  return typeof value === 'string' && (RESIDENT_LINK_KINDS as readonly string[]).includes(value)
}
