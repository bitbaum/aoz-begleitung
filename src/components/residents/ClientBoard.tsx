/**
 * ClientBoard — everyone a staff member accompanies, one row each.
 *
 * One row answers three questions in reading order: WHO, what my own domain
 * needs to know about them (housing, social, job, volunteering), and whether
 * somebody has to act NOW. Most urgent first; the page sorts.
 */

import { RESIDENT_LIST_LABELS } from '@/lib/constants'
import { SUPPORT_LEVEL_LABELS, CLIENT_BOARD_LABELS } from '@/lib/constants/labels/residents'
import { SheetLink } from '@/components/ui/Sheet'
import { STAFF_ROLE_CARE_DOMAIN, type CareRoleId } from '@/lib/config/care'
import { VERY_OVERDUE_THRESHOLD_DAYS } from '@/lib/config/checkin-intervals'
import { GOALS, type GoalId } from '@/lib/config/goals'
import { GOAL_LABELS } from '@/lib/constants/labels/goals'
import { createTranslator } from '@/lib/i18n'
import { deskFor } from '@/lib/config/roles'
import { residentInitials, residentName } from '@/lib/utils/resident-name'
import type { StaffRole } from '@/lib/auth/role-policy'

/** A check-in this close is worth planning. */
const DUE_SOON_DAYS = 5

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ClientBoardItem {
  id: string
  code: string
  displayName: string | null
  /** Required, like `displayName`: optional would let a list forget to select it. */
  isPlaceholder: boolean
  ageRange: string | null
  gender: string
  status: string
  supportLevel: string
  languages: string[]
  createdAt: Date | string
  placements: {
    housingUnit: { code: string }
    startDate: Date | string
    checkIns: { createdAt: Date | string }[]
  }[]
  careSeats: {
    role: string
    staff: { name: string } | null
  }[]
  /** Key/value care attributes from the viewer's domain */
  careAttributes: { key: string; value: string }[]
  /** What they want to achieve, as they chose it. */
  goals: GoalId[]
  incidentCount: number
  daysSinceCheckIn: number | null
  checkInIntervalDays: number
}

export interface ClientBoardProps {
  clients: ClientBoardItem[]
  viewerRole: StaffRole
}

/** What the viewer's own domain wants to know, in one line. */
function domainLine(client: ClientBoardItem, domain: CareRoleId | undefined): string | null {
  // What they said they want is the better answer to "nothing known yet".
  const nothing = client.goals.length > 0 ? null : CLIENT_BOARD_LABELS.nothingYet
  const attr = (key: string) => client.careAttributes.find((a) => a.key === key)?.value
  const L = CLIENT_BOARD_LABELS
  if (domain === 'JOB') {
    const work = attr('work_status')
    const german = attr('german_focus')
    const parts = [
      work && (L.workStatus[work] ?? work),
      attr('job_goal'),
      german && german !== 'none' && `Deutsch: ${german}`,
    ].filter(Boolean)
    return parts.length ? parts.join(' · ') : nothing
  }
  if (domain === 'VOLUNTEERING') {
    const status = attr('engagement_status')
    const parts = [status && (L.engagementStatus[status] ?? status), attr('interest_area')].filter(
      Boolean,
    )
    return parts.length ? parts.join(' · ') : nothing
  }
  if (domain === 'SOCIAL') return attr('next_step') ?? L.noNextStep
  // HOUSING: the check-in at the end of the row already is the domain's signal.
  return null
}

/** A state worth reading, or nothing: "on time" is not news. */
function CheckInState({ days, interval }: { days: number | null; interval: number }) {
  const L = CLIENT_BOARD_LABELS
  if (days === null) return <span className="chip-neutral shrink-0">{L.noCheckIn}</span>
  if (days > interval) {
    return (
      <span
        className={`numeric shrink-0 ${days > interval + VERY_OVERDUE_THRESHOLD_DAYS ? 'chip-error' : 'chip-warning'}`}
      >
        {L.daysWithoutCheckIn(days)}
      </span>
    )
  }
  const left = interval - days
  if (left <= DUE_SOON_DAYS) {
    return <span className="chip-neutral numeric shrink-0">{L.checkInDueIn(left)}</span>
  }
  return null
}

function ClientRow({ client, viewerRole }: { client: ClientBoardItem; viewerRole: StaffRole }) {
  const L = CLIENT_BOARD_LABELS
  const t = createTranslator('de')
  const placement = client.placements[0]
  const team = client.careSeats.flatMap((seat) =>
    seat.staff ? [seat.staff.name.split(' ')[0]] : [],
  )
  const domain = domainLine(client, STAFF_ROLE_CARE_DOMAIN[viewerRole])
  const facts = [
    placement ? placement.housingUnit.code : L.notPlaced,
    // Without a chosen name, residentName() already shows the code.
    client.displayName ? client.code /* resident-code-intentional */ : null,
    team.length ? team.join(', ') : null,
  ].filter(Boolean)

  return (
    <li>
      <SheetLink
        href={`/residents/${client.id}`}
        leading={
          <span className="avatar" aria-hidden="true">
            {residentInitials(client)}
          </span>
        }
        title={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {residentName(client)}
            {client.isPlaceholder && (
              <span className="chip-neutral">{RESIDENT_LIST_LABELS.placeholder}</span>
            )}
            {client.supportLevel !== 'STANDARD' && (
              <span className="chip-neutral">
                {SUPPORT_LEVEL_LABELS[client.supportLevel] ?? client.supportLevel}
              </span>
            )}
            {client.incidentCount > 0 && (
              <span className="chip-warning">{L.incidentCount(client.incidentCount)}</span>
            )}
          </span>
        }
        detail={
          <>
            {client.goals.length > 0 && (
              <span className="block text-ui-text">
                {GOAL_LABELS.wants}: {client.goals.map((id) => t(GOALS[id].labelKey)).join(', ')}
              </span>
            )}
            {domain && <span className="block text-ui-text">{domain}</span>}
            {facts.join(' · ')}
          </>
        }
        trailing={
          deskFor(viewerRole).checkInChip ? (
            <CheckInState days={client.daysSinceCheckIn} interval={client.checkInIntervalDays} />
          ) : undefined
        }
      />
    </li>
  )
}

/** Filtering and the empty state are the page's; the list draws what it is given. */
export function ClientBoard({ clients, viewerRole }: ClientBoardProps) {
  return (
    <ul className="sheet">
      {clients.map((client) => (
        <ClientRow key={client.id} client={client} viewerRole={viewerRole} />
      ))}
    </ul>
  )
}
