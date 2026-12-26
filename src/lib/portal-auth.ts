/**
 * Who is asking in the portal: the signed-in client, and the flat they live in.
 * Used by every portal page and API route.
 */
import { redirect } from 'next/navigation'
import { db, resident, placement } from '@/lib/db'
import { and, eq } from 'drizzle-orm'
import { getSharedIdentities } from '@/lib/auth/shared/session'

export interface PortalAuthResult {
  resident: {
    id: string
    code: string
  }
  placement: {
    id: string
    housingUnitId: string
  }
}

/** The ONE place the portal learns who is asking; every helper below goes through it. */
async function currentResidentCode(): Promise<string | null> {
  return (await getSharedIdentities()).resident?.code ?? null
}

/** The signed-in client's record code, or a redirect. For pages. */
export async function requireResidentCookie(redirectTo = '/login'): Promise<string> {
  const code = await currentResidentCode()
  if (!code) redirect(redirectTo)
  return code
}

/** The signed-in client's record code, or null. For API routes that answer 401. */
export async function getResidentCookie(): Promise<string | null> {
  return currentResidentCode()
}

/** Whether a resident session is present, for navigation (not authorization). */
export async function hasResidentSession(): Promise<boolean> {
  return (await currentResidentCode()) !== null
}

/**
 * Authenticate portal request and return the resident WITHOUT requiring an
 * active placement. Use for self-profile routes: a resident's own name, bio
 * and photo exist independently of whether they are currently placed.
 */
export async function getPortalResident(): Promise<{ id: string; code: string } | null> {
  const residentCode = await currentResidentCode()
  if (!residentCode) return null

  const row = await db.query.resident.findFirst({
    where: eq(resident.code, residentCode),
    columns: { id: true, code: true },
  })
  // Callers expect Prisma's null, not drizzle's undefined.
  return row ?? null
}

/** The same for a page: nobody signed in goes to the sign-in. */
export async function requirePortalResident(): Promise<{ id: string; code: string }> {
  await requireResidentCookie('/login')
  return (await getPortalResident()) ?? redirect('/login')
}

export interface UnitMember {
  id: string
  code: string
  displayName: string | null
  /** Photo timestamp doubles as the cache-busting version; null = no photo. */
  photoVersion: Date | null
}

/** Active members of a housing unit, shaped for display (never includes photo bytes). */
export async function getActiveUnitMembers(housingUnitId: string): Promise<UnitMember[]> {
  const placements = (await db.query.placement.findMany({
    where: and(eq(placement.housingUnitId, housingUnitId), eq(placement.status, 'ACTIVE')),
    columns: {},
    with: {
      resident: {
        columns: {
          id: true,
          code: true,
          displayName: true,
        },
        with: { photo: { columns: { updatedAt: true } } },
      },
    },
    // Cast: the relational result type is poisoned by the schema.ts
    // circular-reference bug (placement is implicitly `any`); at runtime each
    // row carries exactly one resident with an optional photo.
  })) as {
    resident: {
      id: string
      code: string
      displayName: string | null
      photo: { updatedAt: Date } | null
    }
  }[]
  return placements.map((p) => ({
    id: p.resident.id,
    code: p.resident.code,
    displayName: p.resident.displayName,
    photoVersion: p.resident.photo?.updatedAt ?? null,
  }))
}

/**
 * Authenticate portal request and return resident + active placement.
 * Returns null if not authenticated or no active placement.
 */
export async function getPortalAuth(): Promise<PortalAuthResult | null> {
  const residentCode = await currentResidentCode()

  if (!residentCode) return null

  const row = await db.query.resident.findFirst({
    where: eq(resident.code, residentCode),
    columns: { id: true, code: true },
    with: {
      placements: {
        where: eq(placement.status, 'ACTIVE'),
        columns: { id: true, housingUnitId: true },
        limit: 1,
      },
    },
  })

  if (!row) return null

  const active = row.placements[0]
  if (!active) return null

  return {
    resident: { id: row.id, code: row.code },
    placement: { id: active.id, housingUnitId: active.housingUnitId },
  }
}
