'use server'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'

import { logAudit } from '@/lib/audit'
import { mayReviewFact, type ClientFactKind } from '@/lib/client-facts/policy'
import {
  db,
  clientHealthContact,
  clientInsurance,
  clientLegalContact,
  clientPermit,
} from '@/lib/db'
import { logger } from '@/lib/logger'
import { tellClient } from '@/lib/notices/client'
import { getPortalResident } from '@/lib/portal-auth'
import { factSeatsForClient, staffViewerFor } from '@/lib/client-facts/access'
import { residentInWorld } from '@/lib/simulation/world'
import {
  healthContactInputSchema,
  insuranceInputSchema,
  legalContactInputSchema,
  permitInputSchema,
  reviewInputSchema,
} from '@/lib/validation/client-facts'
import { CLIENT_FACT_LABELS as L } from '@/lib/constants/labels'
import { directoryEntry } from '@/lib/db'
import { DIRECTORY_KIND_LABELS, isDirectoryKind } from '@/lib/config/directory'
import {
  clientFactFromEntry,
  entryFitsFact,
  type ClientFactKindForDirectory,
} from '@/lib/directory/entries'

/**
 * S4: a fact picked from the directory. Returns the canonical values to store
 * (so the free-text columns stay filled while both exist), `null` for "typed
 * by hand" (staff review as before), or `'invalid'` for an id that does not
 * name an active entry of a fitting kind.
 */
async function directoryPick(formData: FormData, fact: ClientFactKindForDirectory) {
  const id = formData.get('directoryEntryId')?.toString()
  if (!id) return null
  const entry = await db.query.directoryEntry.findFirst({ where: eq(directoryEntry.id, id) })
  if (!entry || !entryFitsFact(entry, fact)) return 'invalid' as const
  const profession = isDirectoryKind(entry.kind) ? DIRECTORY_KIND_LABELS[entry.kind] : entry.kind
  return { id: entry.id, values: clientFactFromEntry(entry, profession) }
}

/**
 * Saving a client's own admin facts.
 *
 * Every action RETURNS its outcome and never throws for anything the person
 * must act on. This repo has already shipped the other version: a thrown
 * `ValidationError` reached React's error boundary, which cannot tell a system
 * fault from a rule a user must read, so it rendered "Etwas ist
 * schiefgelaufen" AND unmounted the route — destroying fourteen fields the
 * person had just typed. Here that would mean losing an insurance number
 * copied off a card.
 */
export interface ClientFactFormState {
  ok?: boolean
  error?: string
  fieldErrors?: Record<string, string[]>
}

const TABLES = {
  INSURANCE: clientInsurance,
  HEALTH_CONTACT: clientHealthContact,
  LEGAL_CONTACT: clientLegalContact,
  PERMIT: clientPermit,
} as const

const AUDIT_ENTITY = {
  INSURANCE: 'CLIENT_INSURANCE',
  HEALTH_CONTACT: 'CLIENT_HEALTH_CONTACT',
  LEGAL_CONTACT: 'CLIENT_LEGAL_CONTACT',
  PERMIT: 'CLIENT_PERMIT',
} as const

/** Anything the client edits returns to PENDING — including an edit after a confirmation. */
const PENDING_AGAIN = { status: 'PENDING' as const, reviewedBy: null, reviewedAt: null }

function failure(error: string, fieldErrors?: Record<string, string[]>): ClientFactFormState {
  return { ok: false, error, fieldErrors }
}

/**
 * Editing a confirmed fact un-confirms it, deliberately.
 *
 * "Geprüft" records that a member of staff saw a particular set of values. The
 * moment the client changes one, that statement is about something that no
 * longer exists — keeping the badge would let an edit inherit a check nobody
 * performed on it.
 */
export async function saveInsurance(
  _prev: ClientFactFormState,
  formData: FormData,
): Promise<ClientFactFormState> {
  const me = await getPortalResident()
  if (!me) return failure(L.errors.signedOut)

  const parsed = insuranceInputSchema.safeParse({
    id: formData.get('id')?.toString() || undefined,
    insurerName: formData.get('insurerName')?.toString() ?? '',
    policyNumber: formData.get('policyNumber')?.toString() ?? undefined,
    validUntil: formData.get('validUntil')?.toString() ?? undefined,
  })
  if (!parsed.success) {
    return failure(L.errors.checkFields, parsed.error.flatten().fieldErrors)
  }

  const pick = await directoryPick(formData, 'INSURANCE')
  if (pick === 'invalid') return failure(L.errors.checkFields)
  const { id, ...typed } = parsed.data
  const values = {
    ...typed,
    ...(pick ? { insurerName: pick.values.insurerName } : {}),
    directoryEntryId: pick?.id ?? null,
  }
  try {
    if (id) {
      const owned = await db.query.clientInsurance.findFirst({
        where: and(eq(clientInsurance.id, id), eq(clientInsurance.residentId, me.id)),
        columns: { id: true },
      })
      if (!owned) return failure(L.errors.notYours)
      await db
        .update(clientInsurance)
        .set({ ...values, ...PENDING_AGAIN })
        .where(eq(clientInsurance.id, id))
    } else {
      await db.insert(clientInsurance).values({ ...values, residentId: me.id })
    }
  } catch (error) {
    logger.errorWithCause('Saving client insurance failed', error, { residentId: me.id })
    return failure(L.errors.saveFailed)
  }

  await logAudit({
    action: id ? 'UPDATE' : 'CREATE',
    entity: AUDIT_ENTITY.INSURANCE,
    entityId: id ?? me.id,
    reason: L.audit.selfEntered,
  })
  revalidatePath('/portal/unterlagen')
  return { ok: true }
}

export async function saveHealthContact(
  _prev: ClientFactFormState,
  formData: FormData,
): Promise<ClientFactFormState> {
  const me = await getPortalResident()
  if (!me) return failure(L.errors.signedOut)

  const parsed = healthContactInputSchema.safeParse({
    id: formData.get('id')?.toString() || undefined,
    name: formData.get('name')?.toString() ?? '',
    profession: formData.get('profession')?.toString() ?? '',
    phone: formData.get('phone')?.toString() ?? undefined,
    address: formData.get('address')?.toString() ?? undefined,
    note: formData.get('note')?.toString() ?? undefined,
  })
  if (!parsed.success) {
    return failure(L.errors.checkFields, parsed.error.flatten().fieldErrors)
  }

  const pick = await directoryPick(formData, 'HEALTH_CONTACT')
  if (pick === 'invalid') return failure(L.errors.checkFields)
  const { id, ...typed } = parsed.data
  const values = {
    ...typed,
    ...(pick
      ? {
          name: pick.values.name,
          profession: typed.profession || pick.values.profession,
          phone: pick.values.phone,
          address: pick.values.address,
        }
      : {}),
    directoryEntryId: pick?.id ?? null,
  }
  try {
    if (id) {
      const owned = await db.query.clientHealthContact.findFirst({
        where: and(eq(clientHealthContact.id, id), eq(clientHealthContact.residentId, me.id)),
        columns: { id: true },
      })
      if (!owned) return failure(L.errors.notYours)
      await db
        .update(clientHealthContact)
        .set({ ...values, ...PENDING_AGAIN })
        .where(eq(clientHealthContact.id, id))
    } else {
      await db.insert(clientHealthContact).values({ ...values, residentId: me.id })
    }
  } catch (error) {
    logger.errorWithCause('Saving client health contact failed', error, { residentId: me.id })
    return failure(L.errors.saveFailed)
  }

  await logAudit({
    action: id ? 'UPDATE' : 'CREATE',
    entity: AUDIT_ENTITY.HEALTH_CONTACT,
    entityId: id ?? me.id,
    reason: L.audit.selfEntered,
  })
  revalidatePath('/portal/unterlagen')
  return { ok: true }
}

/**
 * F4: a legal contact — who represents or advises the client. Same path as a
 * health contact: own rows only, back to PENDING on every edit, audited.
 */
export async function saveLegalContact(
  _prev: ClientFactFormState,
  formData: FormData,
): Promise<ClientFactFormState> {
  const me = await getPortalResident()
  if (!me) return failure(L.errors.signedOut)

  const parsed = legalContactInputSchema.safeParse({
    id: formData.get('id')?.toString() || undefined,
    name: formData.get('name')?.toString() ?? '',
    organisation: formData.get('organisation')?.toString() ?? undefined,
    role: formData.get('role')?.toString() ?? '',
    phone: formData.get('phone')?.toString() ?? undefined,
    email: formData.get('email')?.toString() ?? undefined,
    note: formData.get('note')?.toString() ?? undefined,
  })
  if (!parsed.success) {
    return failure(L.errors.checkFields, parsed.error.flatten().fieldErrors)
  }

  const pick = await directoryPick(formData, 'LEGAL_CONTACT')
  if (pick === 'invalid') return failure(L.errors.checkFields)
  const { id, ...typed } = parsed.data
  const values = {
    ...typed,
    ...(pick
      ? {
          organisation: pick.values.name,
          role: typed.role || pick.values.profession,
          phone: typed.phone ?? pick.values.phone,
        }
      : {}),
    directoryEntryId: pick?.id ?? null,
  }
  try {
    if (id) {
      const owned = await db.query.clientLegalContact.findFirst({
        where: and(eq(clientLegalContact.id, id), eq(clientLegalContact.residentId, me.id)),
        columns: { id: true },
      })
      if (!owned) return failure(L.errors.notYours)
      await db
        .update(clientLegalContact)
        .set({ ...values, ...PENDING_AGAIN })
        .where(eq(clientLegalContact.id, id))
    } else {
      await db.insert(clientLegalContact).values({ ...values, residentId: me.id })
    }
  } catch (error) {
    logger.errorWithCause('Saving client legal contact failed', error, { residentId: me.id })
    return failure(L.errors.saveFailed)
  }

  await logAudit({
    action: id ? 'UPDATE' : 'CREATE',
    entity: AUDIT_ENTITY.LEGAL_CONTACT,
    entityId: id ?? me.id,
    reason: L.audit.selfEntered,
  })
  revalidatePath('/portal/unterlagen')
  return { ok: true }
}

/** One permit per person, so this upserts rather than appending. */
export async function savePermit(
  _prev: ClientFactFormState,
  formData: FormData,
): Promise<ClientFactFormState> {
  const me = await getPortalResident()
  if (!me) return failure(L.errors.signedOut)

  const parsed = permitInputSchema.safeParse({
    type: formData.get('type')?.toString() ?? 'UNSPECIFIED',
    validUntil: formData.get('validUntil')?.toString() ?? undefined,
  })
  if (!parsed.success) {
    return failure(L.errors.checkFields, parsed.error.flatten().fieldErrors)
  }

  try {
    const existing = await db.query.clientPermit.findFirst({
      where: eq(clientPermit.residentId, me.id),
      columns: { id: true },
    })
    if (existing) {
      await db
        .update(clientPermit)
        .set({ ...parsed.data, ...PENDING_AGAIN })
        .where(eq(clientPermit.id, existing.id))
    } else {
      await db.insert(clientPermit).values({ ...parsed.data, residentId: me.id })
    }
  } catch (error) {
    logger.errorWithCause('Saving client permit failed', error, { residentId: me.id })
    return failure(L.errors.saveFailed)
  }

  await logAudit({
    action: 'UPDATE',
    entity: AUDIT_ENTITY.PERMIT,
    entityId: me.id,
    reason: L.audit.selfEntered,
  })
  revalidatePath('/portal/unterlagen')
  return { ok: true }
}

/** The client may remove anything they entered. It is their record. */
export async function deleteClientFact(
  kind: ClientFactKind,
  id: string,
): Promise<ClientFactFormState> {
  const me = await getPortalResident()
  if (!me) return failure(L.errors.signedOut)

  const table = TABLES[kind]
  try {
    // A plain select rather than `db.query[<computed key>]`: the relational
    // builders are three different generic signatures, so indexing them by a
    // runtime string gives a union TypeScript cannot call. The ownership check
    // is the point here, and it reads the same against any of the three.
    const owned = await db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.id, id), eq(table.residentId, me.id)))
      .limit(1)
    if (owned.length === 0) return failure(L.errors.notYours)
    await db.delete(table).where(eq(table.id, id))
  } catch (error) {
    logger.errorWithCause('Deleting client fact failed', error, { residentId: me.id, kind })
    return failure(L.errors.saveFailed)
  }

  await logAudit({ action: 'DELETE', entity: AUDIT_ENTITY[kind], entityId: id })
  revalidatePath('/portal/unterlagen')
  return { ok: true }
}

/**
 * A member of staff records that they have SEEN this — not that it is true.
 *
 * The permission is checked against the seats this person holds FOR THIS
 * CLIENT, not against their role in the abstract: a Jobcoach may read a permit
 * and may not confirm one, because confirming is a statement Betreuung makes.
 */
export async function reviewClientFact(
  _prev: ClientFactFormState,
  formData: FormData,
): Promise<ClientFactFormState> {
  const parsed = reviewInputSchema.safeParse({
    id: formData.get('id')?.toString() ?? '',
    kind: formData.get('kind')?.toString() ?? '',
    decision: formData.get('decision')?.toString() ?? '',
    staffNote: formData.get('staffNote')?.toString() ?? undefined,
  })
  if (!parsed.success) {
    return failure(L.errors.checkFields, parsed.error.flatten().fieldErrors)
  }

  const { id, kind, decision, staffNote } = parsed.data
  const viewer = await staffViewerFor()
  if (!viewer) return failure(L.errors.signedOut)

  const table = TABLES[kind]
  try {
    const row = await db
      .select({ residentId: table.residentId })
      .from(table)
      .where(eq(table.id, id))
      .limit(1)
    const residentId = row[0]?.residentId
    // Another world's client is "gone" for this viewer.
    if (!residentId || !(await residentInWorld(viewer, residentId))) return failure(L.errors.gone)

    const seats = await factSeatsForClient(viewer, residentId)
    if (!mayReviewFact(kind, { scope: viewer.scope, seatsForClient: seats })) {
      return failure(L.errors.notYourClient)
    }

    await db
      .update(table)
      .set({ status: decision, staffNote, reviewedBy: viewer.userId, reviewedAt: new Date() })
      .where(eq(table.id, id))

    await logAudit({
      action: decision === 'CONFIRMED' ? 'RESOLVE' : 'UPDATE',
      entity: AUDIT_ENTITY[kind],
      entityId: id,
      userId: viewer.userId,
      reason: decision === 'CONFIRMED' ? L.audit.seenByStaff : L.audit.sentBack,
    })
    after(() => tellClient(residentId, 'DOCUMENT', id))
  } catch (error) {
    logger.errorWithCause('Reviewing client fact failed', error, { kind, id })
    return failure(L.errors.saveFailed)
  }

  revalidatePath('/approvals')
  return { ok: true }
}
