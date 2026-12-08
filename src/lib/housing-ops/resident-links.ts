/**
 * People who live / move together — the rules and reads around ResidentLink.
 *
 * A link is a fact staff record («lebt zusammen mit / zieht zusammen mit»),
 * never a score. It changes two things: the matcher puts the flat where the
 * linked person lives (or is about to live) first, and a move offers the
 * linked person along. Both people are of ONE world; every read below keeps
 * to the viewer's.
 */

import { and, eq, inArray, or } from 'drizzle-orm'
import { db, isUniqueViolation, placement, resident, residentLink, transferRequest } from '@/lib/db'
import { isResidentLinkKind, type ResidentLinkKindId } from '@/lib/config/resident-links'
import {
  assertInWorld,
  residentIdInWorld,
  WorldMismatchError,
  type WorldViewer,
} from '@/lib/simulation/world'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'

// =============================================================================
// Pure rules
// =============================================================================

export type LinkRefusal = 'self' | 'kind'

/**
 * The stored order of a pair: smaller id first, so (A, B) and (B, A) are the
 * same row and the unique index refuses the second.
 */
export function orderedPair(
  a: string,
  b: string,
): { residentId: string; linkedResidentId: string } {
  return a < b ? { residentId: a, linkedResidentId: b } : { residentId: b, linkedResidentId: a }
}

/** Why a link cannot be recorded, or null when it can. */
export function linkRefusal(a: string, b: string, kind: unknown): LinkRefusal | null {
  if (a === b) return 'self'
  if (!isResidentLinkKind(kind)) return 'kind'
  return null
}

/** The other person of a stored link, seen from `residentId`. */
export function otherOf(
  row: { residentId: string; linkedResidentId: string },
  residentId: string,
): string {
  return row.residentId === residentId ? row.linkedResidentId : row.residentId
}

export interface LinkedHome {
  residentId: string
  name: string
  /** Where they live now (ACTIVE placement). */
  activeUnitId: string | null
  /** Where an APPROVED transfer request is taking them, not yet carried out. */
  approvedTargetUnitId: string | null
}

/**
 * The flat each linked person belongs to — where they WILL live if an approved
 * move is pending, else where they live now — and who is there, by unit id.
 */
export function togetherUnits(homes: readonly LinkedHome[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const home of homes) {
    const unitId = home.approvedTargetUnitId ?? home.activeUnitId
    if (!unitId) continue
    out.set(unitId, [...(out.get(unitId) ?? []), home.name])
  }
  return out
}

// =============================================================================
// Reads — always the viewer's world
// =============================================================================

export interface ResidentLinkView {
  linkId: string
  kind: ResidentLinkKindId
  other: { id: string; name: string }
  /** The other person has left (EXITED): still shown, never offered to move along. */
  hasLeft: boolean
  /** The other person's ACTIVE placement, if any. */
  placementId: string | null
  housingUnitId: string | null
  unitCode: string | null
}

/** Everyone linked to this resident, in the viewer's world. */
export async function linksOf(
  viewer: WorldViewer,
  residentId: string,
): Promise<ResidentLinkView[]> {
  const rows = await db
    .select({
      id: residentLink.id,
      residentId: residentLink.residentId,
      linkedResidentId: residentLink.linkedResidentId,
      kind: residentLink.kind,
    })
    .from(residentLink)
    .where(
      and(
        or(eq(residentLink.residentId, residentId), eq(residentLink.linkedResidentId, residentId)),
        residentIdInWorld(viewer, residentLink.residentId),
        residentIdInWorld(viewer, residentLink.linkedResidentId),
      ),
    )
  if (rows.length === 0) return []

  const otherIds = rows.map((row) => otherOf(row, residentId))
  const [people, active] = await Promise.all([
    db.query.resident.findMany({
      where: inArray(resident.id, otherIds),
      columns: { ...RESIDENT_NAME_SELECT, status: true },
    }),
    db.query.placement.findMany({
      where: and(inArray(placement.residentId, otherIds), eq(placement.status, 'ACTIVE')),
      columns: { id: true, residentId: true, housingUnitId: true },
      with: { housingUnit: { columns: { code: true } } },
    }),
  ])
  const personById = new Map(people.map((p) => [p.id, p]))
  const placementOf = new Map(active.map((p) => [p.residentId, p]))

  return rows
    .filter((row) => isResidentLinkKind(row.kind) && personById.has(otherOf(row, residentId)))
    .map((row) => {
      const otherId = otherOf(row, residentId)
      const live = placementOf.get(otherId)
      return {
        linkId: row.id,
        kind: row.kind as ResidentLinkKindId,
        other: { id: otherId, name: residentName(personById.get(otherId)!) },
        hasLeft: personById.get(otherId)!.status === 'EXITED',
        placementId: live?.id ?? null,
        housingUnitId: live?.housingUnitId ?? null,
        unitCode: (live?.housingUnit as { code: string } | undefined)?.code ?? null,
      }
    })
}

/** Where each linked person lives or is about to live — for the matcher. */
export async function linkedHomesOf(
  viewer: WorldViewer,
  residentId: string,
): Promise<LinkedHome[]> {
  // Someone who has left lives nowhere the matcher could put this person.
  const links = (await linksOf(viewer, residentId)).filter((link) => !link.hasLeft)
  if (links.length === 0) return []
  const approved = await db
    .select({ residentId: transferRequest.residentId, targetUnitId: transferRequest.targetUnitId })
    .from(transferRequest)
    .where(
      and(
        inArray(
          transferRequest.residentId,
          links.map((l) => l.other.id),
        ),
        eq(transferRequest.status, 'APPROVED'),
        residentIdInWorld(viewer, transferRequest.residentId),
      ),
    )
  const targetOf = new Map(
    approved.filter((r) => r.targetUnitId).map((r) => [r.residentId, r.targetUnitId!]),
  )
  return links.map((link) => ({
    residentId: link.other.id,
    name: link.other.name,
    activeUnitId: link.housingUnitId,
    approvedTargetUnitId: targetOf.get(link.other.id) ?? null,
  }))
}

// =============================================================================
// Write — one place records a link, for the resident page and the intake
// =============================================================================

export type LinkWriteResult =
  { ok: true; id: string } | { ok: false; error: LinkRefusal | 'world' | 'duplicate' }

/**
 * Record that two residents live / move together. Refuses a self-link, an
 * unknown kind, a person outside the viewer's world, and a pair already linked
 * (either direction — the pair is stored ordered).
 */
export async function insertResidentLink(
  viewer: WorldViewer,
  input: { a: string; b: string; kind: unknown; createdById: string | null },
): Promise<LinkWriteResult> {
  const refusal = linkRefusal(input.a, input.b, input.kind)
  if (refusal) return { ok: false, error: refusal }
  try {
    await assertInWorld(viewer, { residentIds: [input.a, input.b] })
  } catch (error) {
    if (error instanceof WorldMismatchError) return { ok: false, error: 'world' }
    throw error
  }
  try {
    const [row] = await db
      .insert(residentLink)
      .values({
        ...orderedPair(input.a, input.b),
        kind: input.kind as ResidentLinkKindId,
        createdById: input.createdById,
      })
      .returning({ id: residentLink.id })
    return { ok: true, id: row.id }
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'duplicate' }
    throw error
  }
}
