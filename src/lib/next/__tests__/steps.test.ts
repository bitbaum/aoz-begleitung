import { describe, expect, it } from 'vitest'
import { WORK_SECTIONS, type DashboardSection } from '@/lib/config/dashboard'
import { TEAM_TASK_KINDS, type TeamTask } from '@/lib/config/team-tasks'
import { answerFor } from '../place'
import { sinceWords, splitLater, stepsFrom, varied, type DeskWork, type Step } from '../steps'

const now = new Date('2026-12-28T09:00:00Z')
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000)

const NOTHING: DeskWork = {
  viewer: { role: 'ADMIN', scope: 'ALL_DOMAINS', isSystemAdmin: true },
  now,
  criticalIncidents: [],
  overdueFollowUps: [],
  overdueCheckIns: [],
  proposalsAwaitingStaff: [],
  problemUnits: [],
  waitingThreads: [],
  waitingApplications: [],
  pendingApprovals: [],
  expiringFacts: [],
  jobQueue: [],
  volunteeringQueue: [],
  unplacedResidents: [],
  pendingTransfers: [],
  openMaintenance: [],
}

const request = {
  applicationId: 'a1',
  opportunityId: 'o1',
  opportunityTitle: 'Velowerkstatt',
  residentId: 'r1',
  name: 'Amina',
  since: ago(1),
}
const message = {
  id: 't1',
  href: '/messages/r2',
  residentId: 'r2',
  name: 'Yusuf',
  waitingSince: ago(4),
}
const task = (kind: TeamTask['kind'], days = 1): TeamTask => ({
  kind,
  id: `${kind}-1`,
  label: 'Hana',
  detail: 'Velowerkstatt',
  href: '/residents/r3',
  since: ago(days),
})

/** One row for every section that counts work. */
const ONE_OF_EACH: Record<string, Partial<DeskWork>> = {
  criticalIncidents: {
    criticalIncidents: [
      { id: 'i1', type: 'NOISE', unitCode: 'B02', unitId: 'u1', daysSinceCreated: 1 },
    ],
  },
  incidents: {
    overdueFollowUps: [{ id: 'i2', subject: 'Hana', unitCode: 'B02', daysOverdue: 2 }],
  },
  checkIns: {
    overdueCheckIns: [
      {
        id: 'p1',
        residentCode: 'RES-1',
        residentDisplayName: 'Hana',
        residentId: 'r3',
        unitCode: 'B02',
        daysSinceLastCheckIn: 20,
        supportLevel: 'STANDARD',
      },
    ],
  },
  proposals: {
    proposalsAwaitingStaff: [
      { id: 'pr1', title: 'Ruhe ab 21 Uhr', unitCode: 'B02', daysWaiting: 1 },
    ],
  },
  messages: { waitingThreads: [message] },
  approvals: {
    pendingApprovals: [{ id: 'f1', name: 'Hana', summary: 'Ausweis B', since: ago(1) }],
  },
  renewals: { expiringFacts: [{ id: 'f2', name: 'Hana', label: 'Ausweis B', daysLeft: 5 }] },
  applications: { waitingApplications: [request] },
  caseload: {
    volunteeringQueue: [
      { residentId: 'r4', name: 'Noor', signal: 'NO_ENGAGEMENT', opportunityId: null },
    ],
  },
  matching: {
    unplacedResidents: [{ id: 'r5', code: 'RES-5', displayName: 'Selam', createdAt: ago(3) }],
  },
  transferRequests: {
    pendingTransfers: [
      {
        id: 'tr1',
        residentCode: 'RES-6',
        residentDisplayName: 'Lena',
        unitCode: 'B02',
        daysSinceCreated: 2,
      },
    ],
  },
  maintenance: {
    openMaintenance: [
      { id: 'm1', title: 'Heizung', unitCode: 'B02', priority: 'HIGH', daysOpen: 1 },
    ],
  },
  teamTasks: { teamTasks: [task('goals')] },
} satisfies Partial<Record<DashboardSection, Partial<DeskWork>>>

describe('one list of next steps', () => {
  it.each(WORK_SECTIONS.map((section) => [section]))(
    'names a step for work under %s, with every answer a person needs',
    (section) => {
      const [step, ...rest] = stepsFrom({ ...NOTHING, ...ONE_OF_EACH[section] })
      expect(rest).toEqual([])
      for (const part of [step.what, step.why, step.done, step.then, step.href]) {
        expect(part.length).toBeGreaterThan(0)
        expect(part).not.toMatch(/undefined|null|NaN/)
      }
      // «Erledigt, wenn {done}. {then}» has to read as sentences.
      expect(step.done).not.toMatch(/\.$/)
      expect(step.then).toMatch(/\.$/)
    },
  )

  it.each(TEAM_TASK_KINDS.map((kind) => [kind]))('has words for the team task %s', (kind) => {
    const [step] = stepsFrom({ ...NOTHING, teamTasks: [task(kind)] })
    expect(step.id).toBe(`${kind}:${kind}-1`)
    expect(step.why).toMatch(/\.$/)
  })

  it('puts safety first, then what waited too long, then who waits', () => {
    const steps = stepsFrom({
      ...NOTHING,
      ...ONE_OF_EACH.criticalIncidents,
      waitingApplications: [request],
      waitingThreads: [message],
      openMaintenance: [
        { id: 'm1', title: 'Heizung', unitCode: 'B02', priority: 'LOW', daysOpen: 20 },
      ],
    })
    expect(steps.map((step) => step.id.split(':')[0])).toEqual([
      'critical',
      'message',
      'repair',
      'request',
    ])
  })

  it('measures lateness in patience, not in days', () => {
    const steps = stepsFrom({
      ...NOTHING,
      waitingThreads: [message],
      openMaintenance: [
        { id: 'm1', title: 'Lampe', unitCode: 'B02', priority: 'LOW', daysOpen: 31 },
      ],
    })
    expect(steps[0].id).toMatch(/^message/)
  })

  it('of two that came today, puts the one first that can wait less', () => {
    const steps = stepsFrom({
      ...NOTHING,
      teamTasks: [task('cvLooks', 0)],
      waitingApplications: [{ ...request, since: ago(0) }],
    })
    expect(steps[0].what).toBe('Amina antworten')
  })

  it('never lets an old wish push out somebody who asked', () => {
    const steps = stepsFrom({
      ...NOTHING,
      teamTasks: [task('goals', 200)],
      waitingApplications: [{ ...request, since: ago(0) }],
    })
    expect(steps.map((step) => step.what)).toEqual([
      'Amina antworten',
      'Hana helfen: Velowerkstatt',
    ])
  })

  it.each([
    ['checkIns', '/placements/p1/checkin'],
    ['proposals', '/rules/decisions'],
    ['applications', '/opportunities/o1'],
    ['approvals', '/approvals'],
  ] as const)('leads %s to the page where it can be finished', (kind, href) => {
    expect(stepsFrom({ ...NOTHING, ...ONE_OF_EACH[kind] })[0].href).toBe(href)
  })

  it('names a request once, though the caseload holds it too', () => {
    const steps = stepsFrom({
      ...NOTHING,
      waitingApplications: [request],
      volunteeringQueue: [
        { residentId: 'r1', name: 'Amina', signal: 'INTEREST_UNANSWERED', opportunityId: 'o1' },
      ],
    })
    expect(steps).toHaveLength(1)
  })

  it('shows a desk nothing it does not hold', () => {
    const steps = stepsFrom({
      ...NOTHING,
      viewer: { role: 'LIEGENSCHAFTEN', scope: 'OWN_DOMAIN', isSystemAdmin: false },
      ...ONE_OF_EACH.checkIns,
      ...ONE_OF_EACH.messages,
    })
    expect(steps).toEqual([])
  })

  it('says a wait the way people say it', () => {
    expect([0, 1, 4].map(sinceWords)).toEqual(['seit heute', 'seit gestern', 'seit 4 Tagen'])
  })
})

describe('later', () => {
  const steps = stepsFrom({
    ...NOTHING,
    ...ONE_OF_EACH.criticalIncidents,
    waitingApplications: [request],
  })
  const tomorrow = ago(-1)

  it('puts a step aside and brings it back on its day', () => {
    const later = new Map([['request:a1', tomorrow]])
    expect(splitLater(steps, later, now).later.map((step) => step.id)).toEqual(['request:a1'])
    expect(splitLater(steps, later, ago(-2)).due).toHaveLength(2)
  })

  it('never puts safety aside', () => {
    expect(splitLater(steps, new Map([['critical:i1', tomorrow]]), now).later).toEqual([])
  })
})

describe('the step of a page', () => {
  const due = stepsFrom({ ...NOTHING, waitingApplications: [request], waitingThreads: [message] })
  const at = (path: string, was: string | null = null) => answerFor({ due, later: [] }, path, was)

  it('knows the page and the person on it', () => {
    expect(at('/opportunities/o1').here?.id).toBe('request:a1')
    expect(at('/residents/r1').here?.id).toBe('request:a1')
    expect(at('/residents/r2').here?.what).toBe('Yusuf antworten')
    expect(at('/housing').here).toBeNull()
  })

  it('names what comes after the work on this page', () => {
    expect(at('/residents/r2').next?.id).toBe('request:a1')
  })

  it('says a step is done once it is off the list, and not when it is only put off', () => {
    expect(at('/residents/r9', 'request:a9').done).toBe(true)
    expect(at('/residents/r1', 'request:a1').done).toBe(false)
    expect(answerFor({ due: [], later: due }, '/residents/r1', 'request:a1').done).toBe(false)
  })
})

describe('the short list', () => {
  const step = (id: string, tier: Step['tier'] = 1): Step => ({
    id,
    tier,
    what: id,
    why: '',
    done: '',
    then: '',
    href: '/',
    lateness: 1,
  })
  const ids = (steps: Step[]) => steps.map((row) => row.id)

  it('names other work before the third step of one kind, and drops nothing', () => {
    const steps = ['tandems:1', 'tandems:2', 'tandems:3', 'tandems:4', 'message:1'].map((id) =>
      step(id),
    )
    expect(ids(varied(steps, 4))).toEqual(['tandems:1', 'tandems:2', 'message:1', 'tandems:3'])
    expect(varied(steps, 10)).toHaveLength(steps.length)
  })

  it('never moves safety back', () => {
    const steps = [step('critical:1', 0), step('critical:2', 0), step('critical:3', 0), step('a:1')]
    expect(ids(varied(steps, 3))).toEqual(['critical:1', 'critical:2', 'critical:3'])
  })
})
