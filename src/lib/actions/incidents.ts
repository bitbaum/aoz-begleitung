'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { tellClient } from '@/lib/notices/client'
import { db, incident, incidentFollowUp, incidentInvolvement } from '@/lib/db'
import { and, desc, eq, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import {
  validateFormData,
  idSchema,
  IncidentInputSchema,
  ResolveIncidentSchema,
  FollowUpInputSchema,
  UpdateMediationTimeSchema,
  readForm,
  refusal,
  type FormRefusal,
} from '@/lib/validation'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { determineEntryStage } from '@/lib/governance/escalation'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { requirePermission } from '@/lib/auth'
import { QUERY_LIMITS } from '@/lib/config/thresholds'
import {
  assertInWorld,
  residentInWorld,
  unitIdInWorld,
  WorldMismatchError,
} from '@/lib/simulation/world'

// Two worlds: an incident belongs to its flat's world. Every write checks the
// flat (and any named resident) is of the acting user's world, and every
// update matches only incidents of that world; reads list only that world.
// The world is always the SIGNED-IN user's — a Server Action never trusts a
// world passed in by its caller.

// Simple schema for clearing follow-up
const ClearFollowUpSchema = z.object({
  incidentId: idSchema,
})

/** Redirects when it worked; otherwise says why, so the report stays on the screen. */
export async function createIncident(formData: FormData): Promise<FormRefusal> {
  const user = await requirePermission('incidents:write')
  const { data, refused } = readForm(
    IncidentInputSchema,
    formData,
    ERROR_MESSAGES.INCIDENT_CREATE_ERROR,
  )
  if (refused) return refused
  await assertInWorld(user, {
    housingUnitIds: [data.housingUnitId],
    residentIds: [data.reportedById, data.subjectId],
  })
  let incidentId: string

  try {
    const [created] = await db
      .insert(incident)
      .values({
        housingUnitId: data.housingUnitId,
        reportedById: data.reportedById || undefined,
        subjectId: data.subjectId || undefined,
        category: data.category,
        type: data.type,
        severity: data.severity,
        description: data.description,
        date: data.date,
        mediationMinutes: data.mediationMinutes ?? undefined,
        // Where this conflict enters the resolution ladder. Safety reports and
        // severe incidents skip the resident-to-resident rungs entirely — nobody
        // is asked to go and negotiate with someone who threatened them.
        resolutionStage: determineEntryStage({
          category: data.category,
          severity: data.severity,
          type: data.type,
        }).stage,
        stageEnteredAt: new Date(),
      })
      .returning()

    await logAudit({
      action: 'CREATE',
      entity: 'INCIDENT',
      entityId: created.id,
      userId: user.id,
      changes: {
        category: data.category,
        type: data.type,
        severity: data.severity,
        housingUnitId: data.housingUnitId,
      },
    })
    incidentId = created.id
  } catch (error) {
    logger.errorWithCause('Failed to create incident', error, { housingUnitId: data.housingUnitId })
    return refusal(ERROR_MESSAGES.INCIDENT_CREATE_ERROR)
  }

  redirect(`/incidents/${incidentId}?created=true`)
}

export async function resolveIncident(formData: FormData): Promise<void> {
  const user = await requirePermission('incidents:write')
  const { incidentId, resolution } = validateFormData(ResolveIncidentSchema, formData)

  try {
    const [updated] = await db
      .update(incident)
      .set({
        resolvedAt: new Date(),
        resolutionStage: 'CLOSED',
        resolution,
      })
      .where(and(eq(incident.id, incidentId), unitIdInWorld(user, incident.housingUnitId)))
      .returning({ id: incident.id, reportedById: incident.reportedById })
    // A missing incident is an error, not a silent success
    if (!updated) throw new Error(ERROR_MESSAGES.INCIDENT_RESOLVE_ERROR)
    after(() => tellClient(updated.reportedById, 'REPORT', incidentId))

    await logAudit({
      action: 'RESOLVE',
      entity: 'INCIDENT',
      entityId: incidentId,
      userId: user.id,
      changes: { resolution },
    })
  } catch (error) {
    logger.errorWithCause('Failed to resolve incident', error, { incidentId })
    throw new Error(ERROR_MESSAGES.INCIDENT_RESOLVE_ERROR)
  }

  revalidatePath('/incidents')
  redirect(`/incidents/${incidentId}?resolved=true`)
}

export async function updateMediationTime(formData: FormData): Promise<void> {
  const user = await requirePermission('incidents:write')
  const { incidentId, mediationMinutes } = validateFormData(UpdateMediationTimeSchema, formData)

  try {
    const [updated] = await db
      .update(incident)
      .set({ mediationMinutes })
      .where(and(eq(incident.id, incidentId), unitIdInWorld(user, incident.housingUnitId)))
      .returning({ id: incident.id })
    // A missing incident is an error, not a silent success
    if (!updated) throw new Error(ERROR_MESSAGES.INCIDENT_UPDATE_MEDIATION_ERROR)

    await logAudit({
      action: 'UPDATE',
      entity: 'INCIDENT',
      entityId: incidentId,
      userId: user.id,
      changes: { mediationMinutes },
    })
  } catch (error) {
    logger.errorWithCause('Failed to update mediation time', error, { incidentId })
    throw new Error(ERROR_MESSAGES.INCIDENT_UPDATE_MEDIATION_ERROR)
  }

  revalidatePath(`/incidents/${incidentId}`)
  revalidatePath('/analytics')
}

export interface ResidentIncidentStats {
  reported: number // Incidents this person reported
  asSubject: number // Incidents where this person was the subject/cause
  involved: number // Incidents where they were involved
  total: number // Total unique incidents
}

export async function getResidentIncidentStats(residentId: string): Promise<ResidentIncidentStats> {
  const user = await requirePermission('incidents:read')
  // A resident of the other world has no incidents as far as this viewer knows.
  if (!(await residentInWorld(user, residentId))) {
    return { reported: 0, asSubject: 0, involved: 0, total: 0 }
  }
  const [reported, asSubject, involved] = await Promise.all([
    db.$count(incident, eq(incident.reportedById, residentId)),
    db.$count(incident, eq(incident.subjectId, residentId)),
    db.$count(incidentInvolvement, eq(incidentInvolvement.residentId, residentId)),
  ])

  // Count unique incidents (reporter, subject, or involved)
  const uniqueIncidents = await db.query.incident.findMany({
    where: or(
      eq(incident.reportedById, residentId),
      eq(incident.subjectId, residentId),
      inArray(
        incident.id,
        db
          .select({ id: incidentInvolvement.incidentId })
          .from(incidentInvolvement)
          .where(eq(incidentInvolvement.residentId, residentId)),
      ),
    ),
    columns: { id: true },
  })

  return {
    reported,
    asSubject,
    involved,
    total: uniqueIncidents.length,
  }
}

export async function getHousingUnitIncidentHistory(housingUnitId: string) {
  const user = await requirePermission('incidents:read')
  const incidents = await db.query.incident.findMany({
    where: and(
      eq(incident.housingUnitId, housingUnitId),
      unitIdInWorld(user, incident.housingUnitId),
    ),
    with: {
      reportedBy: { columns: { id: true, code: true } },
      subject: { columns: { id: true, code: true } },
      involvedResidents: {
        with: {
          resident: { columns: { id: true, code: true } },
        },
      },
    },
    orderBy: [desc(incident.date)],
    limit: QUERY_LIMITS.entityHistory,
  })

  return {
    incidents,
    stats: {
      total: incidents.length,
      open: incidents.filter((i) => !i.resolvedAt).length,
      interpersonal: incidents.filter((i) => i.category === 'INTERPERSONAL').length,
      maintenance: incidents.filter((i) => i.category === 'MAINTENANCE').length,
    },
  }
}

// =============================================================================
// FOLLOW-UP ACTIONS
// =============================================================================

export async function addFollowUp(formData: FormData): Promise<void> {
  const user = await requirePermission('incidents:write')
  const data = validateFormData(FollowUpInputSchema, formData)
  const target = await db.query.incident.findFirst({
    where: and(eq(incident.id, data.incidentId), unitIdInWorld(user, incident.housingUnitId)),
    columns: { id: true },
  })
  if (!target) throw new WorldMismatchError()

  try {
    // Create the follow-up record
    const [followUp] = await db
      .insert(incidentFollowUp)
      .values({
        incidentId: data.incidentId,
        action: data.action,
        notes: data.notes,
        outcome: data.outcome,
        staffName: data.staffName,
        scheduledNextDate: data.scheduledNextDate,
      })
      .returning()

    // Update the incident with next follow-up date and priority
    const updateData: Partial<typeof incident.$inferInsert> = {}
    if (data.scheduledNextDate) {
      updateData.nextFollowUpDate = data.scheduledNextDate
    }
    if (data.followUpPriority) {
      updateData.followUpPriority = data.followUpPriority
    }

    if (Object.keys(updateData).length > 0) {
      await db.update(incident).set(updateData).where(eq(incident.id, data.incidentId))
    }

    await logAudit({
      action: 'CREATE',
      entity: 'INCIDENT',
      entityId: data.incidentId,
      userId: user.id,
      changes: { followUpId: followUp.id, action: data.action },
    })
  } catch (error) {
    logger.errorWithCause('Failed to add follow-up', error, { incidentId: data.incidentId })
    throw new Error(ERROR_MESSAGES.FOLLOWUP_CREATE_ERROR)
  }

  revalidatePath('/incidents')
  revalidatePath(`/incidents/${data.incidentId}`)
}

export async function getIncidentWithFollowUps(incidentId: string) {
  const user = await requirePermission('incidents:read')
  return (
    (await db.query.incident.findFirst({
      where: and(eq(incident.id, incidentId), unitIdInWorld(user, incident.housingUnitId)),
      with: {
        housingUnit: true,
        reportedBy: true,
        subject: true,
        involvedResidents: {
          with: { resident: true },
        },
        followUps: {
          orderBy: [desc(incidentFollowUp.createdAt)],
        },
      },
    })) ?? null
  )
}

export async function clearFollowUpReminder(formData: FormData): Promise<void> {
  const user = await requirePermission('incidents:write')
  const { incidentId } = validateFormData(ClearFollowUpSchema, formData)

  try {
    const [updated] = await db
      .update(incident)
      .set({
        nextFollowUpDate: null,
        followUpPriority: null,
      })
      .where(and(eq(incident.id, incidentId), unitIdInWorld(user, incident.housingUnitId)))
      .returning({ id: incident.id })
    // A missing incident is an error, not a silent success
    if (!updated) throw new Error(ERROR_MESSAGES.REMINDER_DELETE_ERROR)

    await logAudit({
      action: 'UPDATE',
      entity: 'INCIDENT',
      entityId: incidentId,
      userId: user.id,
      changes: { nextFollowUpDate: null, followUpPriority: null },
    })
  } catch (error) {
    logger.errorWithCause('Failed to clear follow-up reminder', error, { incidentId })
    throw new Error(ERROR_MESSAGES.REMINDER_DELETE_ERROR)
  }

  revalidatePath('/incidents')
}
