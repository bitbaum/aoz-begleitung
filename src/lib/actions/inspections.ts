'use server'

/**
 * Inspections — the housing manager plans, the inspector fills in.
 *
 * Every action returns a state for `useActionState` (or redirects), never a
 * thrown error a page boundary would render as "something went wrong". Every
 * change is audited. What is deliberately absent: any resident's name in an
 * inspection, an email, an audit entry or an inspector's screen — a visit is
 * about rooms, and the household learns of it from the booking itself.
 *
 * Two worlds: an inspection belongs to its unit's world. Every write checks
 * the unit is of the acting user's world (an other-world id behaves like an
 * unknown one); inspectors are picked from that world; and an inspector
 * account a /demo persona creates is simulated.
 */

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { db, housingUnit, inspection, inspectionFinding, maintenanceRequest } from '@/lib/db'
import { getCurrentUser, requirePermission } from '@/lib/auth'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { idSchema } from '@/lib/validation/schemas'
import { sendEmail } from '@/lib/email/service'
import { claimPath, issueClaimInvite } from '@/lib/auth/claim-invites'
import { getAppUrl } from '@/lib/config/app-url'
import { titleOf } from '@/lib/config/desks'
import { INSPECTION_KINDS, INSPECTION_KIND_LABELS } from '@/lib/config/inspections'
import { answersFromFormData, parseAnswers } from '@/lib/surveys/questions'
import {
  canCancel,
  canSchedule,
  mayFillInspection,
  maintenanceFromFinding,
  newInspectionValues,
  parseFindings,
  parseScheduleWindow,
  SCHEDULE_ERROR_TEXT,
  storedQuestions,
} from '@/lib/housing-ops/inspections'
import {
  inspectionAssignedMail,
  inspectionWithdrawnMail,
  inspectorClaimMail,
} from '@/lib/housing-ops/mail'
import {
  listInspectors,
  provisionInspector,
  staffEmail,
} from '@/lib/housing-ops/inspector-accounts'
import { findActiveInspector, residentsLivingIn } from '@/lib/housing-ops/queries'
import {
  assertSpotsOfUnit,
  unitIdInWorld,
  unitWorldFilter,
  viewerWorld,
  WorldMismatchError,
} from '@/lib/simulation/world'
import { sendInspectionNotices } from '@/lib/notifications/inspection-notice'

export interface InspectionActionState {
  ok?: boolean
  error?: string
  /** A sentence for the person who acted, e.g. whether the email went out. */
  message?: string
  /** A claim link, shown ONCE to the manager when the email could not carry it. */
  claimUrl?: string
}

function revalidateInspection(id?: string) {
  revalidatePath('/inspections')
  revalidatePath('/inspections/mine')
  if (id) revalidatePath(`/inspections/${id}`)
}

// =============================================================================
// Create (periodic / other, by hand)
// =============================================================================

const CreateInspectionSchema = z.object({
  housingUnitId: idSchema,
  spotId: idSchema.optional().or(z.literal('').transform(() => undefined)),
  kind: z.enum(INSPECTION_KINDS),
})

export async function createInspection(formData: FormData): Promise<void> {
  const user = await requirePermission('inspections:manage')
  const parsed = CreateInspectionSchema.safeParse({
    housingUnitId: formData.get('housingUnitId'),
    spotId: formData.get('spotId') ?? undefined,
    kind: formData.get('kind'),
  })
  if (!parsed.success) redirect('/inspections?error=invalid')

  const unit = await db.query.housingUnit.findFirst({
    where: and(eq(housingUnit.id, parsed.data.housingUnitId), unitWorldFilter(user)),
    columns: { id: true },
  })
  if (!unit) redirect('/inspections?error=invalid')
  // A chosen room must be a room OF this unit — a spot has no world of its
  // own, so membership is what keeps the inspection inside the viewer's world.
  try {
    await assertSpotsOfUnit(parsed.data.housingUnitId, [parsed.data.spotId])
  } catch (error) {
    if (error instanceof WorldMismatchError) redirect('/inspections?error=invalid')
    throw error
  }

  const [row] = await db
    .insert(inspection)
    .values(
      newInspectionValues({
        kind: parsed.data.kind,
        housingUnitId: parsed.data.housingUnitId,
        spotId: parsed.data.spotId ?? null,
        createdById: user.id,
      }),
    )
    .returning({ id: inspection.id })

  await logAudit({
    action: 'CREATE',
    entity: 'INSPECTION',
    entityId: row.id,
    userId: user.id,
    changes: {
      kind: parsed.data.kind,
      housingUnitId: parsed.data.housingUnitId,
      spotId: parsed.data.spotId ?? null,
    },
  })
  revalidateInspection()
  redirect(`/inspections/${row.id}`)
}

// =============================================================================
// Schedule — and tell the inspector and the household
// =============================================================================

/** Mail the inspector who is no longer coming, and say on screen what happened. */
async function tellInspectorOff(
  actor: Parameters<typeof viewerWorld>[0],
  inspector: { id: string; name: string },
  visit: Parameters<typeof inspectionWithdrawnMail>[0],
): Promise<string> {
  const email = await staffEmail(inspector.id)
  let sent = false
  if (email && !viewerWorld(actor)) {
    const mail = inspectionWithdrawnMail(visit)
    sent = await sendEmail([email], mail.subject, mail.html)
  }
  return sent
    ? `${inspector.name} weiss per E-Mail, dass der Termin entfällt.`
    : `Bitte rufen Sie ${inspector.name} an: Die Absage ging nicht per E-Mail raus.`
}

export async function scheduleInspection(
  _previous: InspectionActionState,
  formData: FormData,
): Promise<InspectionActionState> {
  const user = await requirePermission('inspections:manage')
  const id = idSchema.safeParse(formData.get('inspectionId'))
  const inspectorId = idSchema.safeParse(formData.get('inspectorId'))
  if (!id.success) return { error: 'Inspektion nicht gefunden.' }
  if (!inspectorId.success) return { error: 'Bitte eine Inspektor*in wählen.' }

  const window = parseScheduleWindow(
    String(formData.get('from') ?? ''),
    String(formData.get('until') ?? ''),
    new Date(),
  )
  if (!window.ok) return { error: SCHEDULE_ERROR_TEXT[window.error] }

  const inspector = await findActiveInspector(user, inspectorId.data)
  if (!inspector) return { error: 'Diese Inspektor*in gibt es nicht (mehr).' }

  const current = await db.query.inspection.findFirst({
    where: and(eq(inspection.id, id.data), unitIdInWorld(user, inspection.housingUnitId)),
    with: {
      housingUnit: { columns: { id: true, code: true, address: true } },
      spot: { columns: { code: true, label: true } },
      inspector: { columns: { id: true, name: true } },
    },
  })
  if (!current) return { error: 'Inspektion nicht gefunden.' }
  if (!canSchedule(current.status)) return { error: 'Diese Inspektion ist abgeschlossen.' }

  const now = new Date()
  // Atomic: only an open inspection is (re)booked — a submit in between wins.
  const updated = await db
    .update(inspection)
    .set({
      status: 'SCHEDULED',
      inspectorId: inspector.id,
      scheduledFor: window.from,
      scheduledUntil: window.until,
      scheduledById: user.id,
      scheduledAt: now,
      // The household's notice is the booking itself (portal reads it live),
      // so it is "sent" the moment the booking exists.
      residentsNotifiedAt: now,
    })
    .where(
      and(eq(inspection.id, id.data), inArray(inspection.status, ['TO_SCHEDULE', 'SCHEDULED'])),
    )
    .returning({ id: inspection.id })
  if (updated.length === 0) return { error: 'Diese Inspektion ist abgeschlossen.' }

  const unit = current.housingUnit as unknown as { id: string; code: string; address: string }
  const spot = current.spot as unknown as { code: string; label: string | null } | null
  const household = await residentsLivingIn(unit.id)

  const email = await staffEmail(inspector.id)
  let emailSent = false
  // A /demo persona never sends mail: the address it typed may be anyone's.
  if (email && !viewerWorld(user)) {
    const mail = inspectionAssignedMail({
      inspectionId: current.id,
      kindLabel: INSPECTION_KIND_LABELS[current.kind],
      address: unit.address,
      unitCode: unit.code,
      spotLabel: spot ? (spot.label ?? spot.code) : null,
      from: window.from,
      until: window.until,
      rescheduled: current.status === 'SCHEDULED',
    })
    emailSent = await sendEmail([email], mail.subject, mail.html)
  }

  // Somebody else was booked until now: they must not turn up.
  const before = current.inspector as unknown as { id: string; name: string } | null
  let replaced: string | null = null
  if (
    before &&
    before.id !== inspector.id &&
    current.status === 'SCHEDULED' &&
    current.scheduledFor &&
    current.scheduledUntil
  ) {
    replaced = await tellInspectorOff(user, before, {
      kindLabel: INSPECTION_KIND_LABELS[current.kind],
      address: unit.address,
      unitCode: unit.code,
      from: current.scheduledFor,
      until: current.scheduledUntil,
      reassigned: true,
    })
  }

  // Each resident with a confirmed address also gets the notice by mail, in
  // their language. Never fails the booking: the portal card shows it anyway.
  let householdEmailed = 0
  try {
    const outcomes = await sendInspectionNotices(user, unit.id, {
      id: current.id,
      kind: current.kind,
      from: window.from,
      until: window.until,
      inspectorName: inspector.name,
    })
    householdEmailed = outcomes.sent ?? 0
  } catch (error) {
    logger.errorWithCause('Failed to mail inspection notices', error, { inspectionId: current.id })
  }

  await logAudit({
    action: 'UPDATE',
    entity: 'INSPECTION',
    entityId: current.id,
    userId: user.id,
    changes: {
      status: 'SCHEDULED',
      inspectorId: inspector.id,
      scheduledFor: window.from.toISOString(),
      scheduledUntil: window.until.toISOString(),
      inspectorEmailed: emailSent,
      // A count, never a list: who lives there is Placement's business.
      householdNotified: household,
      householdEmailed,
    },
  })

  revalidateInspection(current.id)
  revalidatePath('/portal')
  return {
    ok: true,
    message: [
      emailSent
        ? `${inspector.name} wurde per E-Mail informiert.`
        : `${inspector.name} konnte nicht per E-Mail erreicht werden — bitte den Termin selbst mitteilen.`,
      household > 0
        ? `${household} Bewohner*innen sehen den Termin im Portal` +
          (householdEmailed > 0 ? `, ${householdEmailed} davon auch per E-Mail.` : '.')
        : 'In der Wohnung lebt zurzeit niemand.',
      replaced,
    ]
      .filter(Boolean)
      .join(' '),
  }
}

// =============================================================================
// Cancel
// =============================================================================

export async function cancelInspection(formData: FormData): Promise<InspectionActionState> {
  const user = await requirePermission('inspections:manage')
  const id = idSchema.safeParse(formData.get('inspectionId'))
  if (!id.success) return { error: 'Inspektion nicht gefunden.' }
  const reason =
    String(formData.get('reason') ?? '')
      .trim()
      .slice(0, 500) || null

  const current = await db.query.inspection.findFirst({
    where: and(eq(inspection.id, id.data), unitIdInWorld(user, inspection.housingUnitId)),
    with: {
      housingUnit: { columns: { id: true, code: true, address: true } },
      inspector: { columns: { id: true, name: true } },
    },
  })
  if (!current) return { error: 'Inspektion nicht gefunden.' }
  if (!canCancel(current.status)) return { error: 'Diese Inspektion ist abgeschlossen.' }
  const updated = await db
    .update(inspection)
    .set({ status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason })
    .where(
      and(eq(inspection.id, id.data), inArray(inspection.status, ['TO_SCHEDULE', 'SCHEDULED'])),
    )
    .returning({ id: inspection.id })
  if (updated.length === 0) return { error: 'Diese Inspektion ist abgeschlossen.' }

  // Whoever was told that somebody is coming is told that nobody is.
  const told: string[] = []
  const { scheduledFor: from, scheduledUntil: until } = current
  if (current.status === 'SCHEDULED' && from && until) {
    const unit = current.housingUnit as unknown as { id: string; code: string; address: string }
    const inspector = current.inspector as unknown as { id: string; name: string } | null
    if (inspector) {
      told.push(
        await tellInspectorOff(user, inspector, {
          kindLabel: INSPECTION_KIND_LABELS[current.kind],
          address: unit.address,
          unitCode: unit.code,
          from,
          until,
          reassigned: false,
        }),
      )
    }
    const household = await residentsLivingIn(unit.id)
    let emailed = 0
    try {
      const outcomes = await sendInspectionNotices(
        user,
        unit.id,
        { id: current.id, kind: current.kind, from, until, inspectorName: inspector?.name ?? null },
        { cancelled: true },
      )
      emailed = outcomes.sent ?? 0
    } catch (error) {
      logger.errorWithCause('Failed to mail a cancelled inspection', error, {
        inspectionId: current.id,
      })
    }
    if (household > 0) {
      told.push(
        emailed >= household
          ? 'Alle in der Wohnung wissen es per E-Mail.'
          : `In der Wohnung leben ${household} Personen, ${emailed} davon wissen es per E-Mail. Bitte sagen Sie es den anderen telefonisch.`,
      )
    }
  }

  await logAudit({
    action: 'UPDATE',
    entity: 'INSPECTION',
    entityId: id.data,
    userId: user.id,
    changes: { status: 'CANCELLED' },
    reason: reason ?? undefined,
  })
  revalidateInspection(id.data)
  revalidatePath('/portal')
  return { ok: true, message: ['Abgesagt.', ...told].join(' ') }
}

// =============================================================================
// Submit — the inspector's checklist; repairs open themselves
// =============================================================================

export async function submitInspection(
  _previous: InspectionActionState,
  formData: FormData,
): Promise<InspectionActionState> {
  const user = await getCurrentUser()
  if (!user) return { error: 'Bitte melden Sie sich erneut an.' }
  const id = idSchema.safeParse(formData.get('inspectionId'))
  if (!id.success) return { error: 'Inspektion nicht gefunden.' }

  const current = await db.query.inspection.findFirst({
    where: and(eq(inspection.id, id.data), unitIdInWorld(user, inspection.housingUnitId)),
    columns: {
      id: true,
      status: true,
      inspectorId: true,
      questions: true,
      kind: true,
      housingUnitId: true,
      spotId: true,
    },
  })
  // One answer for "not yours" and "not there": an inspector must not learn
  // which ids exist.
  if (!current || !mayFillInspection(user, current)) {
    return { error: 'Diese Inspektion ist Ihnen nicht (mehr) zugewiesen.' }
  }

  const questions = storedQuestions(current.questions)
  if (!questions) return { error: 'Die Checkliste dieser Inspektion ist beschädigt.' }
  const answers = parseAnswers(questions, answersFromFormData(questions, formData))
  if (!answers.ok) {
    return {
      error:
        answers.reason === 'empty'
          ? 'Bitte mindestens einen Punkt der Checkliste ausfüllen.'
          : 'Die Angaben sind ungültig.',
    }
  }

  let findingsRaw: unknown = []
  try {
    findingsRaw = JSON.parse(String(formData.get('findings') ?? '[]'))
  } catch {
    return { error: 'Die Befunde sind ungültig.' }
  }
  const findings = parseFindings(findingsRaw)
  if (!findings) return { error: 'Die Befunde sind ungültig.' }
  const summary =
    String(formData.get('summary') ?? '')
      .trim()
      .slice(0, 2000) || null

  const kindLabel = INSPECTION_KIND_LABELS[current.kind]
  let openedRepairs: string[] = []
  try {
    openedRepairs = await db.transaction(async (tx) => {
      const claimed = await tx
        .update(inspection)
        .set({
          status: 'DONE',
          answers: answers.answers,
          summary,
          completedAt: new Date(),
        })
        .where(
          and(
            eq(inspection.id, current.id),
            eq(inspection.status, 'SCHEDULED'),
            eq(inspection.inspectorId, user.id),
          ),
        )
        .returning({ id: inspection.id })
      if (claimed.length === 0) throw new Error('inspection no longer open')

      const repairs: string[] = []
      for (const finding of findings) {
        let maintenanceRequestId: string | null = null
        if (finding.needsRepair) {
          const [repair] = await tx
            .insert(maintenanceRequest)
            .values(
              maintenanceFromFinding(finding, {
                id: current.id,
                housingUnitId: current.housingUnitId,
                spotId: current.spotId,
                kindLabel,
              }),
            )
            .returning({ id: maintenanceRequest.id })
          maintenanceRequestId = repair.id
          repairs.push(repair.id)
        }
        await tx.insert(inspectionFinding).values({
          inspectionId: current.id,
          description: finding.description,
          location: finding.location,
          needsRepair: finding.needsRepair,
          category: finding.category,
          maintenanceRequestId,
        })
      }
      return repairs
    })
  } catch (error) {
    if (error instanceof Error && error.message === 'inspection no longer open') {
      return { error: 'Diese Inspektion ist Ihnen nicht (mehr) zugewiesen.' }
    }
    logger.errorWithCause('Failed to submit inspection', error, { inspectionId: current.id })
    return { error: 'Speichern fehlgeschlagen. Bitte versuchen Sie es erneut.' }
  }

  await logAudit({
    action: 'UPDATE',
    entity: 'INSPECTION',
    entityId: current.id,
    userId: user.id,
    changes: { status: 'DONE', findings: findings.length, repairsOpened: openedRepairs.length },
  })
  for (const repairId of openedRepairs) {
    await logAudit({
      action: 'CREATE',
      entity: 'MAINTENANCE',
      entityId: repairId,
      userId: user.id,
      changes: { fromInspection: current.id },
      reason: 'Automatisch aus einem Inspektionsbefund eröffnet',
    })
  }

  revalidateInspection(current.id)
  revalidatePath('/maintenance')
  return {
    ok: true,
    message:
      openedRepairs.length > 0
        ? `Gespeichert. ${openedRepairs.length} Reparatur(en) wurden gemeldet an: ${titleOf('LIEGENSCHAFTEN')}.`
        : 'Gespeichert. Vielen Dank.',
  }
}

// =============================================================================
// Inspector accounts
// =============================================================================

const InspectorAccountSchema = z.object({
  name: z.string().trim().min(2, 'Bitte einen Namen angeben (mind. 2 Zeichen).').max(120),
  email: z.string().trim().email('Bitte eine gültige E-Mail-Adresse angeben.').max(200),
})

export async function createInspectorAccount(
  _previous: InspectionActionState,
  formData: FormData,
): Promise<InspectionActionState> {
  const user = await requirePermission('inspections:manage')
  const parsed = InspectorAccountSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Ungültige Angaben.' }

  let provisioned
  try {
    provisioned = await provisionInspector(user, parsed.data)
  } catch (error) {
    logger.errorWithCause('Failed to create inspector account', error)
    return { error: 'Speichern fehlgeschlagen.' }
  }
  if (!provisioned.ok) {
    return {
      error:
        provisioned.error === 'emailTaken'
          ? 'Diese E-Mail-Adresse ist bereits registriert.'
          : 'Es konnte kein Zugangscode erzeugt werden. Bitte erneut versuchen.',
    }
  }

  await logAudit({
    action: 'CREATE',
    entity: 'STAFF_USER',
    entityId: provisioned.userId,
    userId: user.id,
    changes: { role: 'INSPEKTION' },
    reason: 'Inspektor*in erfasst',
  })

  const invite = await issueClaimInvite(provisioned.userId, user.id)
  if (!invite.ok)
    return { ok: true, message: 'Erfasst. Der Übernahme-Link konnte nicht erstellt werden.' }
  await logAudit({
    action: 'UPDATE',
    entity: 'STAFF_USER',
    entityId: provisioned.userId,
    userId: user.id,
    reason: 'Übernahme-Link erstellt',
  })

  const claimUrl = `${getAppUrl()}${claimPath(invite.token)}`
  const mail = inspectorClaimMail({
    name: parsed.data.name,
    claimUrl,
    invitedByName: user.name,
    expiresAt: invite.expiresAt,
  })
  // A /demo persona never sends mail to a real inbox: it gets the link on
  // screen instead, like a failed send.
  const emailSent = viewerWorld(user)
    ? false
    : await sendEmail([parsed.data.email], mail.subject, mail.html)

  revalidatePath('/inspections')
  return emailSent
    ? {
        ok: true,
        message: `${parsed.data.name} wurde erfasst und hat den Übernahme-Link per E-Mail erhalten.`,
      }
    : {
        ok: true,
        message: `${parsed.data.name} wurde erfasst. Die E-Mail ging nicht raus — geben Sie den Link selbst weiter:`,
        claimUrl,
      }
}

/** For the scheduling picker. */
export async function inspectorOptions() {
  const user = await requirePermission('inspections:manage')
  return listInspectors(user)
}
