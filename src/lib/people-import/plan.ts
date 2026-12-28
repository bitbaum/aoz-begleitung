/**
 * What an import would do, person by person, before anything is written: a new
 * file, gaps filled in one that exists, or nothing. The same plan is made again
 * when it is carried out, so what was shown is what happens.
 */
import { and, inArray, isNotNull } from 'drizzle-orm'
import type { AuthUser } from '@/lib/auth'
import { canStaffWorkDomain, CARE_ROLE_LABELS, type CareRoleId } from '@/lib/config/care'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { accountIdentity, careAssignment, db, resident, sharedAuthUser, user } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { residentWorldFilter, userWorldFilter } from '@/lib/simulation/world'
import { plain } from './columns'
import type { ListedPerson } from './read'

export type PlannedKind = 'new' | 'fill' | 'known' | 'sameName' | 'skip'

export interface PlannedPerson extends ListedPerson {
  kind: PlannedKind
  /** The file it fills, or the one with the same name. */
  residentId: string | null
  /** What will be written: for an existing file only what was empty. */
  values: Record<string, unknown>
  seats: { role: CareRoleId; staffId: string }[]
  /** The address is free and will be put on the file. */
  invite: string | null
}

type Existing = typeof resident.$inferSelect

const CHUNK = 1000

async function inChunks<Row>(values: string[], read: (part: string[]) => Promise<Row[]>) {
  const rows: Row[] = []
  for (let at = 0; at < values.length; at += CHUNK)
    rows.push(...(await read(values.slice(at, at + CHUNK))))
  return rows
}

async function addressOwners(emails: string[]) {
  const rows = await inChunks(emails, (part) =>
    db
      .select({ email: sharedAuthUser.email, residentId: accountIdentity.residentId })
      .from(sharedAuthUser)
      .leftJoin(accountIdentity, eq(accountIdentity.sharedUserId, sharedAuthUser.id))
      .where(inArray(sharedAuthUser.email, part)),
  )
  return new Map(rows.map((row) => [row.email, row.residentId]))
}

const isEmpty = (value: unknown) =>
  value === null || value === undefined || (Array.isArray(value) && value.length === 0)

export async function planPeople(
  viewer: AuthUser,
  people: readonly ListedPerson[],
): Promise<PlannedPerson[]> {
  const codes = people.flatMap(({ code }) => code ?? [])
  const owners = await addressOwners(people.flatMap(({ email }) => email ?? []))
  const ownedIds = [...owners.values()].flatMap((id) => id ?? [])
  const inWorld = residentWorldFilter(viewer)
  const [byCode, byAddress, named, staff, takenCodes] = await Promise.all([
    inChunks(codes, (part) =>
      db.query.resident.findMany({ where: and(inWorld, inArray(resident.code, part)) }),
    ),
    inChunks(ownedIds, (part) =>
      db.query.resident.findMany({ where: and(inWorld, inArray(resident.id, part)) }),
    ),
    db
      .select({ id: resident.id, name: resident.displayName })
      .from(resident)
      .where(
        and(
          inWorld,
          isNotNull(resident.displayName),
          inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
        ),
      ),
    db
      .select({
        id: user.id,
        name: user.name,
        role: user.role,
        scope: user.scope,
        email: sharedAuthUser.email,
      })
      .from(user)
      .leftJoin(accountIdentity, eq(accountIdentity.staffId, user.id))
      .leftJoin(sharedAuthUser, eq(sharedAuthUser.id, accountIdentity.sharedUserId))
      .where(and(eq(user.active, true), userWorldFilter(viewer))),
    // A code is unique across both worlds, so the other one's counts as taken.
    inChunks(codes, (part) =>
      db.select({ code: resident.code }).from(resident).where(inArray(resident.code, part)),
    ),
  ])
  const files = new Map<string, Existing>(byAddress.map((row) => [row.id, row]))
  const fileOfCode = new Map(byCode.map((row) => [row.code, row]))
  const taken = new Set(takenCodes.map(({ code }) => code))
  const fileOfName = new Map(named.map((row) => [plain(row.name!), row.id]))
  const held = await inChunks([...new Set([...byCode, ...byAddress].map(({ id }) => id))], (part) =>
    db
      .select({ residentId: careAssignment.residentId, role: careAssignment.role })
      .from(careAssignment)
      .where(inArray(careAssignment.residentId, part)),
  )
  const isHeld = new Set(held.map(({ residentId, role }) => `${residentId}:${role}`))

  const seen = new Map<string, number>()
  const seenBefore = (key: string | null, row: number) => {
    if (!key) return null
    const first = seen.get(key)
    if (first === undefined) seen.set(key, row)
    return first ?? null
  }

  return people.map((person): PlannedPerson => {
    const notes = [...person.notes]
    const plan = (kind: PlannedKind, more: Partial<PlannedPerson> = {}): PlannedPerson => ({
      ...person,
      notes,
      kind,
      residentId: null,
      values: {},
      seats: [],
      invite: null,
      ...more,
    })
    if (!person.name && !person.code) {
      notes.push('Weder Name noch Code')
      return plan('skip')
    }
    const twice = [
      seenBefore(person.code && `code:${person.code}`, person.row),
      seenBefore(person.email && `mail:${person.email}`, person.row),
    ].find((row) => row !== null)
    if (twice) {
      notes.push(`Steht schon in Zeile ${twice}`)
      return plan('skip')
    }

    const owner = person.email ? owners.get(person.email) : undefined
    const file =
      (person.code ? fileOfCode.get(person.code) : undefined) ??
      (owner ? files.get(owner) : undefined)
    if (!file && person.code && taken.has(person.code)) {
      notes.push('Dieser Code ist schon vergeben')
      return plan('skip')
    }

    const seats = Object.entries(person.contacts).flatMap(([role, text]) => {
      const colleague = staff.find(
        (row) =>
          (plain(row.name) === plain(text) || row.email === text.toLowerCase()) &&
          canStaffWorkDomain(row, role as CareRoleId),
      )
      if (!colleague)
        notes.push(`${CARE_ROLE_LABELS[role as CareRoleId]}: «${text}» nicht im Team gefunden`)
      return colleague && !(file && isHeld.has(`${file.id}:${role}`))
        ? [{ role: role as CareRoleId, staffId: colleague.id }]
        : []
    })
    // An address somebody signs in with already is never moved to another file.
    const isFree = person.email !== null && !owners.has(person.email)
    if (person.email && !isFree && owner !== file?.id)
      notes.push('Die E-Mail-Adresse gehört schon zu einem anderen Konto')
    const invite = isFree && !viewer.isSimulated ? person.email : null

    const said: Record<string, unknown> = { ...person.facts }
    if (person.name) said.displayName = person.name
    if (file) {
      const values = Object.fromEntries(
        Object.entries(said).filter(([key]) => isEmpty(file[key as keyof Existing])),
      )
      const isMore = Object.keys(values).length > 0 || seats.length > 0
      return plan(isMore ? 'fill' : 'known', { residentId: file.id, values, seats, invite })
    }
    const sameName = person.name ? fileOfName.get(plain(person.name)) : undefined
    return sameName
      ? plan('sameName', { residentId: sameName, values: said, seats, invite })
      : plan('new', { values: said, seats, invite })
  })
}
