/**
 * What this colleague does next, as ONE list.
 *
 * Work arrives as queues (requests, messages, repairs …), but a working day is
 * a row of single steps. Each step answers the four questions a person has:
 * what do I do, why now, when is it done, what happens then. The start page,
 * the line on every other page and /api/next all read this list, so they never
 * name different things.
 *
 * ORDER. Safety first. Then whatever has waited longer than its patience,
 * measured in patience: a message after two days is later than a repair after
 * five. Then people who are waiting, then work the desk plans itself. A wish
 * (somebody wants to learn German) is not a question left open: it counts as
 * planned work, or the oldest wishes would push out everybody who asked today. Only
 * time decides, never anything about a person, and `why` says it in words.
 *
 * Pure: rows and `now` in, steps out.
 */
import type { StaffCapabilities } from '@/lib/auth/role-policy'
import type {
  CriticalIncident,
  OverdueCheckIn,
  PendingTransferRequest,
  ProblemUnit,
  ProposalAwaitingStaff,
  UnfinishedMove,
  UnplacedResident,
} from '@/components/dashboard/types'
import { AWAITING_ANSWER_SIGNAL } from '@/lib/care/queue'
import { sectionVisible, type DashboardSection } from '@/lib/config/dashboard'
import { JOB_SIGNAL_COPY } from '@/lib/config/job-integration-docs'
import { TEAM_TASKS, type TeamTask, type TeamTaskKind } from '@/lib/config/team-tasks'
import { VOLUNTEERING_SIGNAL_COPY } from '@/lib/config/volunteering-signals'
import { INCIDENT_TYPE_LABELS_SHORT, getLabel } from '@/lib/constants/labels'
import type { WaitingApplication } from '@/lib/inbox/waiting'
import type { JobQueueItem } from '@/lib/jobcoach/queue'
import type { VolunteeringQueueItem } from '@/lib/volunteering/queue'
import { residentName } from '@/lib/utils/resident-name'

export interface Step {
  /** Stable across visits: «later» is remembered under it. */
  id: string
  /** The thing to do, starting with whom or what it is about. */
  what: string
  why: string
  /** Completes «Erledigt, wenn …». */
  done: string
  /** What the product does by itself afterwards. */
  then: string
  href: string
  residentId?: string
  /** 0 safety, 1 later than its patience, 2 somebody waits, 3 planned work. */
  tier: 0 | 1 | 2 | 3
  /** Days waited, in units of this kind's patience. */
  lateness: number
}

/** The queues a desk can hold, as the start page loads them. */
export interface DeskWork {
  viewer: StaffCapabilities
  now: Date
  criticalIncidents: CriticalIncident[]
  overdueFollowUps: {
    id: string
    subject: string | null
    unitCode: string | null
    daysOverdue: number
  }[]
  overdueCheckIns: OverdueCheckIn[]
  proposalsAwaitingStaff: ProposalAwaitingStaff[]
  problemUnits: ProblemUnit[]
  waitingThreads: {
    id: string
    href: string
    name: string
    waitingSince: Date
    residentId?: string
  }[]
  waitingApplications: WaitingApplication[]
  pendingApprovals: {
    id: string
    name: string
    summary: string
    residentId?: string
    since?: Date
  }[]
  expiringFacts: {
    id: string
    name: string
    label: string
    daysLeft: number
    residentId?: string
  }[]
  jobQueue: JobQueueItem[]
  volunteeringQueue: VolunteeringQueueItem[]
  unplacedResidents: UnplacedResident[]
  pendingTransfers: PendingTransferRequest[]
  unfinishedMoves?: UnfinishedMove[]
  openMaintenance: {
    id: string
    title: string
    unitCode: string
    priority: string
    daysOpen: number
  }[]
  teamTasks?: TeamTask[]
}

const DAY = 86_400_000
const daysBetween = (from: Date, to: Date) =>
  Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY))

/** «seit heute», «seit gestern», «seit 4 Tagen». */
export function sinceWords(days: number): string {
  if (days <= 0) return 'seit heute'
  return days === 1 ? 'seit gestern' : `seit ${days} Tagen`
}

/** «vor 4 Tagen», the same way. */
function agoWords(days: number): string {
  if (days <= 0) return 'heute'
  return days === 1 ? 'gestern' : `vor ${days} Tagen`
}

/** How long each kind may wait, and whether a person is on the other side. */
function urgency(waited: number, patience: number, personWaits: boolean) {
  const isLate = waited >= patience
  return {
    tier: (isLate ? 1 : personWaits ? 2 : 3) as 1 | 2 | 3,
    // Of two that arrived today, the one that can wait less comes first.
    lateness: (waited + 0.01) / patience,
  }
}

export const REPAIR_PATIENCE = { URGENT: 1, HIGH: 3, NORMAL: 14, LOW: 30 } as const

/** The wording of every team task. `label` is a person or a thing. */
const TEAM_STEPS: Record<
  TeamTaskKind,
  {
    what: (label: string, detail: string) => string
    why?: string
    done: string
    then: string
    patience: number
    personWaits: boolean
  }
> = {
  reports: {
    what: (label) => `Meldung «${label}» lesen`,
    done: 'der nächste Schritt und ein Datum feststehen',
    then: 'Am abgemachten Tag erinnert Sie das Portal ans Nachfassen.',
    patience: 1,
    personWaits: true,
  },
  appointments: {
    what: (label) => `Terminwunsch von ${label} beantworten`,
    done: 'Sie zu- oder abgesagt haben',
    then: 'Der Termin steht danach bei Ihnen beiden.',
    patience: 1,
    personWaits: true,
  },
  goals: {
    what: (label, detail) => `${label} helfen: ${detail}`,
    why: 'Das möchte diese Person erreichen, und noch niemand hilft dabei',
    done: 'Sie «Ich kümmere mich» gewählt haben',
    then: 'Im Portal steht dann, wer hilft.',
    patience: 365,
    personWaits: false,
  },
  clientMoves: {
    what: (label) => `Mit ${label} den nächsten Schritt machen`,
    done: 'der neue Stand eingetragen ist',
    then: 'Wird es danach still, erinnert Sie das Portal ans Nachfragen.',
    patience: 2,
    personWaits: true,
  },
  quiet: {
    what: (label) => `Bei ${label} nachfragen`,
    done: 'der neue Stand eingetragen ist. Noch nichts Neues? «Später» wählen',
    then: 'Das Portal fragt Sie wieder, bis es ein Ergebnis gibt.',
    patience: 7,
    personWaits: false,
  },
  cvLooks: {
    what: (label) => `Lebenslauf von ${label} anschauen`,
    done: 'Ihre Rückmeldung gesendet ist',
    then: 'Sie steht im Portal direkt beim Lebenslauf.',
    patience: 3,
    personWaits: true,
  },
  drafts: {
    what: (label) => `«${label}» prüfen`,
    done: 'der Platz veröffentlicht oder abgelehnt ist',
    then: 'Veröffentlicht sehen ihn alle im Portal.',
    patience: 3,
    personWaits: true,
  },
  leads: {
    what: (label) => `${label} ansehen`,
    done: 'Sie die passenden aufgenommen haben',
    then: 'Aufgenommen steht die Stelle im Portal, und wer so etwas sucht, bekommt Bescheid.',
    patience: 7,
    personWaits: false,
  },
  tandems: {
    what: (label) => `Tandem von ${label} weiterbringen`,
    done: 'der offene Punkt geklärt ist',
    then: 'Beide sehen den neuen Stand.',
    patience: 5,
    personWaits: true,
  },
  complaints: {
    what: () => 'Beschwerde beantworten',
    done: 'eine Antwort verschickt ist',
    then: 'Die Antwort erscheint im Portal.',
    patience: 2,
    personWaits: true,
  },
  moves: {
    what: (label) => `${label} eine neue Wohnung zuteilen`,
    done: 'der neue Platz eingetragen ist',
    then: 'Die Abnahme der alten Wohnung steht dann von selbst auf der Liste.',
    patience: 7,
    personWaits: true,
  },
  inspections: {
    what: (label) => `Termin für ${label} festlegen`,
    done: 'Datum und zuständige Person eingetragen sind',
    then: 'Die Leute in der Wohnung sehen den Besuch in ihrem Portal.',
    patience: 7,
    personWaits: false,
  },
  withoutTeam: {
    what: (label) => `Ansprechperson für ${label} bestimmen`,
    done: 'jemand aus dem Team eingetragen ist',
    then: 'Nachrichten und Fristen landen danach bei dieser Person.',
    patience: 2,
    personWaits: true,
  },
  suggestions: {
    what: (label) => `Vorschlag «${label}» prüfen`,
    done: 'er veröffentlicht oder abgelehnt ist',
    then: 'Veröffentlicht erscheint er bei den Aktivitäten.',
    patience: 5,
    personWaits: true,
  },
  reportedPosts: {
    what: (label) => `Gemeldetes Inserat «${label}» ansehen`,
    done: 'Sie entschieden haben',
    then: 'Das Inserat bleibt oder verschwindet für alle.',
    patience: 1,
    personWaits: true,
  },
}

/** Every step this viewer can take, the first one first. */
export function stepsFrom(work: DeskWork): Step[] {
  const { viewer, now } = work
  const when = <T>(section: DashboardSection, rows: readonly T[] | undefined): readonly T[] =>
    sectionVisible(viewer, section) ? (rows ?? []) : []
  const waited = (since: Date) => daysBetween(since, now)

  const requests = when('applications', work.waitingApplications)
  const requested = new Set(requests.map((row) => `${row.residentId}:${row.opportunityId}`))

  const caseload = (
    rows: readonly {
      residentId: string
      name: string
      signal: string
      opportunityId: string | null
    }[],
    copyOf: (signal: string) => { title: string; action: string },
  ): Step[] =>
    rows
      .filter(
        (row) =>
          row.signal !== AWAITING_ANSWER_SIGNAL ||
          !requested.has(`${row.residentId}:${row.opportunityId}`),
      )
      .map((row) => ({
        id: `caseload:${row.signal}:${row.residentId}`,
        what: `Mit ${row.name} weitergehen`,
        why: `${copyOf(row.signal).title}. ${copyOf(row.signal).action}`,
        done: 'der neue Stand eingetragen ist',
        then: 'Das Portal meldet sich, wenn es wieder still wird.',
        href: row.opportunityId
          ? `/opportunities/${row.opportunityId}`
          : `/residents/${row.residentId}`,
        residentId: row.residentId,
        tier: row.signal === AWAITING_ANSWER_SIGNAL ? 2 : 3,
        lateness: 0,
      }))

  const steps: Step[] = [
    ...when('criticalIncidents', work.criticalIncidents).map((row): Step => ({
      id: `critical:${row.id}`,
      what: `Kritischen Vorfall in ${row.unitCode} ansehen`,
      why: `${getLabel(INCIDENT_TYPE_LABELS_SHORT, row.type)}, gemeldet ${agoWords(row.daysSinceCreated)}. Sicherheit geht vor.`,
      done: 'der Vorfall gelöst ist',
      then: 'Er bleibt zuoberst, bis er gelöst ist.',
      href: `/incidents/${row.id}`,
      tier: 0,
      lateness: row.daysSinceCreated,
    })),
    ...when('incidents', work.overdueFollowUps).map((row): Step => ({
      id: `followUp:${row.id}`,
      what: `Bei ${row.subject ?? row.unitCode ?? 'einem Vorfall'} nachfassen`,
      why: `Der abgemachte Tag war ${agoWords(row.daysOverdue)}.`,
      done: 'eingetragen ist, was herauskam und wie es weitergeht',
      then: 'Mit einem neuen Datum erinnert Sie das Portal wieder.',
      href: `/incidents/${row.id}`,
      tier: 1,
      lateness: 1 + row.daysOverdue / 3,
    })),
    ...when('checkIns', work.overdueCheckIns).map((row): Step => {
      const name = residentName({ code: row.residentCode, displayName: row.residentDisplayName })
      return {
        id: `checkIn:${row.id}`,
        what: `Mit ${name} sprechen`,
        why: `Das letzte Gespräch war ${agoWords(row.daysSinceLastCheckIn)}. Vereinbart ist öfter.`,
        done: 'Sie eingetragen haben, wie es geht',
        then: 'Das nächste Gespräch steht dann von selbst auf der Liste.',
        href: `/placements/${row.id}/checkin`,
        residentId: row.residentId,
        tier: row.isVeryOverdue ? 1 : 3,
        lateness: row.isVeryOverdue ? 1 : 0.5,
      }
    }),
    ...when('proposals', work.proposalsAwaitingStaff).map((row): Step => ({
      id: `proposal:${row.id}`,
      what: `Über «${row.title}» entscheiden`,
      why: `Die Wohnung ${row.unitCode} hat abgestimmt und wartet ${sinceWords(row.daysWaiting)}.`,
      done: 'Sie bestätigt oder abgelehnt haben',
      then: 'Die Regel gilt danach für alle in der Wohnung.',
      href: '/rules/decisions',
      ...urgency(row.daysWaiting, 3, true),
    })),
    ...when('incidents', work.problemUnits)
      .filter((row) => row.unresolvedCount > 0)
      .map((row): Step => ({
        id: `conflicts:${row.id}`,
        what: `Zusammenleben in ${row.code} ansehen`,
        why: `${row.unresolvedCount === 1 ? 'Ein Konflikt ist' : `${row.unresolvedCount} Konflikte sind`} dort noch offen.`,
        done: 'alle Konflikte dort gelöst sind',
        then: 'An abgemachte Tage erinnert Sie das Portal einzeln.',
        href: `/housing/${row.id}`,
        tier: 3,
        lateness: 0.4,
      })),
    ...when('messages', work.waitingThreads).map((row): Step => ({
      id: `message:${row.id}:${row.waitingSince.getTime()}`,
      what: `${row.name} antworten`,
      why: `Die Nachricht wartet ${sinceWords(waited(row.waitingSince))}.`,
      done: 'Sie geantwortet haben',
      then: 'Ihre Antwort erscheint sofort im Portal.',
      href: row.href,
      residentId: row.residentId,
      ...urgency(waited(row.waitingSince), 2, true),
    })),
    ...requests.map((row): Step => ({
      id: `request:${row.applicationId}`,
      what: `${row.name} antworten`,
      why: `Interesse an «${row.opportunityTitle}», wartet ${sinceWords(waited(row.since))}.`,
      done: 'Sie die Anfrage übernommen haben',
      then: 'Danach bewerben Sie sich zusammen. Wird es still, erinnert Sie das Portal.',
      href: `/opportunities/${row.opportunityId}`,
      residentId: row.residentId,
      ...urgency(waited(row.since), 2, true),
    })),
    ...when('approvals', work.pendingApprovals).map((row): Step => ({
      id: `approval:${row.id}`,
      what: `Angaben von ${row.name} ansehen`,
      why: row.since ? `${row.summary}, eingetragen ${agoWords(waited(row.since))}.` : row.summary,
      done: 'Sie bestätigt oder zurückgefragt haben',
      then: 'Läuft etwas davon ab, meldet es das Portal rechtzeitig.',
      href: '/approvals',
      residentId: row.residentId,
      ...urgency(row.since ? waited(row.since) : 0, 4, true),
    })),
    ...when('renewals', work.expiringFacts).map((row): Step => ({
      id: `renewal:${row.id}`,
      what: `Mit ${row.name} verlängern: ${row.label}`,
      why:
        row.daysLeft < 0
          ? row.daysLeft === -1
            ? 'Seit gestern abgelaufen.'
            : `Seit ${-row.daysLeft} Tagen abgelaufen.`
          : row.daysLeft === 0
            ? 'Läuft heute ab.'
            : row.daysLeft === 1
              ? 'Läuft morgen ab.'
              : `Läuft in ${row.daysLeft} Tagen ab.`,
      done: `das neue Datum bei ${row.name} im Portal steht`,
      then: 'Vor dem nächsten Ablauf meldet sich das Portal wieder.',
      href: row.residentId ? `/residents/${row.residentId}?tab=documents` : '/approvals',
      residentId: row.residentId,
      tier: row.daysLeft <= 14 ? 1 : 3,
      lateness: row.daysLeft <= 14 ? 1 + (14 - row.daysLeft) / 14 : 0.3,
    })),
    ...caseload(
      when('caseload', work.jobQueue),
      (signal) => JOB_SIGNAL_COPY[signal as JobQueueItem['signal']],
    ),
    ...caseload(
      when('caseload', work.volunteeringQueue),
      (signal) => VOLUNTEERING_SIGNAL_COPY[signal as VolunteeringQueueItem['signal']],
    ),
    ...when('matching', work.unplacedResidents).map((row): Step => ({
      id: `place:${row.id}`,
      what: `Ein Zimmer für ${residentName(row)} finden`,
      why: `Noch ohne Platz, ${sinceWords(waited(row.createdAt))}.`,
      done: 'ein Platz eingetragen ist',
      then: 'Der Einzug steht danach mit seinen Schritten bereit.',
      href: `/matching?resident=${row.id}`,
      residentId: row.id,
      ...urgency(waited(row.createdAt), 7, true),
    })),
    ...when('transferRequests', work.unfinishedMoves).map((row): Step => ({
      id: `unfinishedMove:${row.residentId}`,
      what: `Umzug von ${row.name} abschliessen`,
      why: `Ausgezogen, aber noch nirgends eingezogen${row.daysSince === null ? '' : `, ${sinceWords(row.daysSince)}`}.`,
      done: 'der neue Platz eingetragen ist',
      then: 'Die Abnahme der alten Wohnung steht von selbst auf der Liste.',
      href: `/transfer-requests/complete?resident=${row.residentId}`,
      residentId: row.residentId,
      ...urgency(row.daysSince ?? 1, 1, true),
    })),
    ...when('transferRequests', work.pendingTransfers).map((row): Step => ({
      id: `transfer:${row.id}`,
      what: `Umzugswunsch von ${residentName({ code: row.residentCode, displayName: row.residentDisplayName })} beantworten`,
      why: `Wartet ${sinceWords(row.daysSinceCreated)}.`,
      done: 'Sie zugestimmt oder abgelehnt haben',
      then: 'Bei einem Ja suchen Sie danach die neue Wohnung.',
      href: '/transfer-requests',
      ...urgency(row.daysSinceCreated, 5, true),
    })),
    ...when('maintenance', work.openMaintenance).map((row): Step => ({
      id: `repair:${row.id}`,
      what: `Reparatur «${row.title}» weiterbringen`,
      why: `${row.unitCode}, offen ${sinceWords(row.daysOpen)}.`,
      done: 'sie erledigt ist',
      then: 'Wer sie gemeldet hat, sieht den neuen Stand.',
      href: `/maintenance/${row.id}`,
      ...urgency(
        row.daysOpen,
        REPAIR_PATIENCE[row.priority as keyof typeof REPAIR_PATIENCE] ?? REPAIR_PATIENCE.NORMAL,
        true,
      ),
    })),
    ...when('teamTasks', work.teamTasks).map((task): Step => {
      const copy = TEAM_STEPS[task.kind]
      const days = waited(task.since)
      return {
        id: `${task.kind}:${task.id}`,
        what: copy.what(task.label, task.detail ?? ''),
        why: copy.why
          ? `${copy.why}, ${sinceWords(days)}.`
          : task.detail
            ? `${task.detail}, ${sinceWords(days)}.`
            : `${TEAM_TASKS[task.kind].title}, ${sinceWords(days)}.`,
        done: copy.done,
        then: copy.then,
        href: task.href,
        residentId: /^\/residents\/([^/?#]+)/.exec(task.href)?.[1],
        ...urgency(days, copy.patience, copy.personWaits),
      }
    }),
  ]

  return steps.sort(
    (a, b) => a.tier - b.tier || b.lateness - a.lateness || a.id.localeCompare(b.id),
  )
}

/** How many steps of one kind the short list names before other work gets a line. */
const SAME_KIND = 2

/**
 * The first `count` steps for the short list. Twenty proposals of one kind
 * would hide everything else that waits, so after two of a kind the next kind
 * comes first. Nothing is dropped and safety is never moved.
 */
export function varied(steps: readonly Step[], count: number): Step[] {
  const seen = new Map<string, number>()
  const first: Step[] = []
  const more: Step[] = []
  for (const step of steps) {
    const kind = step.id.split(':', 1)[0]
    const n = (seen.get(kind) ?? 0) + 1
    seen.set(kind, n)
    if (step.tier === 0 || n <= SAME_KIND) first.push(step)
    else more.push(step)
  }
  return [...first, ...more].slice(0, count)
}

/** Put aside until a day of the colleague's choosing. Safety cannot wait. */
export function splitLater(
  steps: readonly Step[],
  later: ReadonlyMap<string, Date>,
  now: Date,
): { due: Step[]; later: (Step & { until: Date })[] } {
  const due: Step[] = []
  const aside: (Step & { until: Date })[] = []
  for (const step of steps) {
    const until = later.get(step.id)
    if (until && until > now && step.tier !== 0) aside.push({ ...step, until })
    else due.push(step)
  }
  return { due, later: aside.sort((a, b) => a.until.getTime() - b.until.getTime()) }
}
