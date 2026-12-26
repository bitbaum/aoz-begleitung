/**
 * The viewer's own next appointments: with clients, and for whoever runs the
 * buildings the booked inspections. They used to be visible only one client
 * at a time, so nobody could see their own day.
 */
import { and, asc, eq, gte, lt } from 'drizzle-orm'
import { hasPermission, type StaffCapabilities } from '@/lib/auth/role-policy'
import { INSPECTION_KIND_LABELS } from '@/lib/config/inspections'
import { appointment, db, housingUnit, inspection, resident } from '@/lib/db'
import { residentWorldFilter, unitIdInWorld, type WorldViewer } from '@/lib/simulation/world'
import { residentName } from '@/lib/utils/resident-name'
import { startOfZurichDay } from '@/lib/utils/local-time'

export const MY_DAY_DAYS = 7

export interface DayEntry {
  id: string
  at: Date
  label: string
  detail: string
  href: string
}

export async function loadMyDay(
  viewer: StaffCapabilities & WorldViewer & { id: string },
  now: Date,
): Promise<DayEntry[]> {
  // From this morning: what was at nine is still today's work at ten.
  const from = startOfZurichDay(now)
  const until = new Date(now.getTime() + MY_DAY_DAYS * 86_400_000)

  const [meetings, visits] = await Promise.all([
    db
      .select({
        id: appointment.id,
        at: appointment.startsAt,
        title: appointment.title,
        location: appointment.location,
        residentId: resident.id,
        code: resident.code,
        displayName: resident.displayName,
      })
      .from(appointment)
      .innerJoin(resident, eq(resident.id, appointment.residentId))
      .where(
        and(
          eq(appointment.staffId, viewer.id),
          eq(appointment.status, 'SCHEDULED'),
          gte(appointment.startsAt, from),
          lt(appointment.startsAt, until),
          residentWorldFilter(viewer),
        ),
      )
      .orderBy(asc(appointment.startsAt)),
    hasPermission(viewer, 'inspections:manage')
      ? db
          .select({
            id: inspection.id,
            at: inspection.scheduledFor,
            kind: inspection.kind,
            unit: housingUnit.code,
          })
          .from(inspection)
          .innerJoin(housingUnit, eq(housingUnit.id, inspection.housingUnitId))
          .where(
            and(
              eq(inspection.status, 'SCHEDULED'),
              gte(inspection.scheduledFor, from),
              lt(inspection.scheduledFor, until),
              unitIdInWorld(viewer, inspection.housingUnitId),
            ),
          )
      : [],
  ])

  return [
    ...meetings.map((row) => ({
      id: row.id,
      at: row.at,
      label: residentName(row),
      detail: [row.title, row.location].filter(Boolean).join(' · '),
      href: `/residents/${row.residentId}?tab=overview#termine`,
    })),
    ...visits.flatMap((row) =>
      row.at
        ? [
            {
              id: row.id,
              at: row.at,
              label: row.unit,
              detail: INSPECTION_KIND_LABELS[row.kind],
              href: `/inspections/${row.id}`,
            },
          ]
        : [],
    ),
  ].sort((a, b) => a.at.getTime() - b.at.getTime())
}
