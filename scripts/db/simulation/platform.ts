/**
 * `--reset` for the platform tables that hang off a simulated identity but
 * belong to no single stream: mail bookkeeping and uploaded documents.
 *
 * NotificationOptOut / NotificationDelivery have NO foreign key (the subject
 * is a User or a Resident), so nothing cascades: without this step a reset
 * would leave rows pointing at ids that no longer exist. Matched on the
 * subject kind AND a simulated parent, never on an id prefix.
 *
 * ResidentDocument (and its blob) cascades from the resident; explicit so a
 * relaxed cascade cannot make the reset fail. Claim links are in the core
 * reset already.
 */
import { and, eq, inArray, or } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { notificationDelivery, notificationOptOut, residentDocument } from '@/lib/db'
import type { SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

export function platformResetSteps(db: SimulationDb): ResetStep[] {
  const sim = simulatedParents(db)
  const forSubject = (table: { subjectKind: AnyPgColumn; subjectId: AnyPgColumn }) =>
    or(
      and(eq(table.subjectKind, 'staff'), inArray(table.subjectId, sim.users)),
      and(eq(table.subjectKind, 'resident'), inArray(table.subjectId, sim.residents)),
    )
  return [
    {
      label: 'notification opt-outs',
      query: db.delete(notificationOptOut).where(forSubject(notificationOptOut)),
    },
    {
      label: 'notification deliveries',
      query: db.delete(notificationDelivery).where(forSubject(notificationDelivery)),
    },
    {
      label: 'resident documents',
      query: db.delete(residentDocument).where(inArray(residentDocument.residentId, sim.residents)),
    },
  ]
}
