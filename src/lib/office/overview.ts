import { and, count, desc, eq, gte, isNull, lt, type SQL } from 'drizzle-orm'
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core'
import { prepared, type PreparedAction, type Provider, type Trend } from '@bitbaum/adminkit'
import type { AuthUser } from '@/lib/auth'
import { getSystemConfig } from '@/lib/actions/config'
import { BRAND, hasModule } from '@/lib/config/brand'
import {
  complaint,
  db,
  incident,
  message,
  messageThread,
  placement,
  presentationLink,
  presentationQuestion,
  resident,
  user,
} from '@/lib/db'
import { EMAIL_CONFIG } from '@/lib/email/config'
import { loadStartSteps } from './start'
import {
  residentIdInWorld,
  residentWorldFilter,
  unitIdInWorld,
  userWorldFilter,
  viewerWorld,
} from '@/lib/simulation/world'
import { growthProvider } from '@bitbaum/adminkit/growth'
import { loadGrowth } from './growth'
import { isSeller } from './seller'
import { getDateDaysAgo } from '@/lib/utils'
import { formatMeetingTime } from '@/lib/utils/local-time'

/** A client who wrote and has had no answer for this long is the owner's business too. */
export const UNANSWERED_DAYS = 3
/** An invited colleague who has not come in after this long probably lost the mail. */
const UNUSED_ACCESS_DAYS = 7

const people = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

/** Clients who spoke last, unless somebody said that needs no answer. */
async function unansweredSince(viewer: AuthUser): Promise<Date[]> {
  const last = await db
    .selectDistinctOn([message.threadId], {
      at: message.createdAt,
      fromResident: message.authorResidentId,
      settledAt: messageThread.settledAt,
    })
    .from(message)
    .innerJoin(messageThread, eq(messageThread.id, message.threadId))
    .where(residentIdInWorld(viewer, messageThread.residentId))
    .orderBy(message.threadId, desc(message.createdAt))
  const limit = getDateDaysAgo(UNANSWERED_DAYS)
  return last
    .filter(
      (row) =>
        row.fromResident !== null &&
        row.at < limit &&
        (row.settledAt === null || row.at > row.settledAt),
    )
    .map((row) => row.at)
}

const oldest = (dates: Date[]) =>
  new Date(Math.min(...dates.map((date) => date.getTime()))).toISOString()

function providers(viewer: AuthUser): Provider[] {
  const world = viewerWorld(viewer)
  // Mail, accounts and the baseline are the real installation's; the demo Admin
  // cannot change them, so they are not on their list of things to do.
  const installationIsNotTheirs = world
  return [
    async () => {
      if (!(await isSeller(viewer))) return []
      return growthProvider(() => loadGrowth(viewer), {
        write: (organisation, _step, { contact }) =>
          `Eine Nachricht an ${contact.name ?? organisation} liegt bereit.`,
        writeDetail: 'Lesen, anpassen, senden.',
        writeDo: 'Ansehen',
        post: '',
        postDetail: '',
        postDo: '',
        meet: {
          title: ({ organisation, contact }, on) =>
            `Gespräch mit ${contact.name ?? organisation}: ${formatMeetingTime(on)}`,
          detail: 'Die Fragen liegen bereit. Danach schreiben Sie auf, was die Person gesagt hat.',
          do: 'Gespräch öffnen',
        },
      })()
    },
    async () => (installationIsNotTheirs ? [] : loadStartSteps(viewer)),
    async () => {
      const waiting = await unansweredSince(viewer)
      if (waiting.length === 0) return []
      return [
        {
          id: 'messages',
          area: 'customers',
          urgency: 'now',
          title: people(
            waiting.length,
            `Eine Person wartet seit mehr als ${UNANSWERED_DAYS} Tagen auf eine Antwort.`,
            `Personen warten seit mehr als ${UNANSWERED_DAYS} Tagen auf eine Antwort.`,
          ),
          act: { label: 'Nachrichten öffnen', href: '/messages' },
          since: oldest(waiting),
        },
      ]
    },
    async () => {
      if (!hasModule('complaints')) return []
      const open = await db.query.complaint.findMany({
        where: and(eq(complaint.isSimulated, world), eq(complaint.status, 'OPEN')),
        columns: { createdAt: true },
      })
      if (open.length === 0) return []
      return [
        {
          id: 'complaints',
          area: 'quality',
          urgency: 'now',
          title: people(
            open.length,
            'Eine Beschwerde ist noch nicht beantwortet.',
            'Beschwerden sind noch nicht beantwortet.',
          ),
          act: { label: 'Beschwerden öffnen', href: '/complaints' },
          since: oldest(open.map((row) => row.createdAt)),
        },
      ]
    },
    async () => {
      const open = await db
        .select({ id: presentationQuestion.id, at: presentationQuestion.createdAt })
        .from(presentationQuestion)
        .innerJoin(presentationLink, eq(presentationLink.id, presentationQuestion.linkId))
        .where(and(isNull(presentationQuestion.doneAt), eq(presentationLink.isSimulated, world)))
      if (open.length === 0) return []
      return [
        {
          id: 'questions',
          area: 'customers',
          urgency: 'now',
          title: people(
            open.length,
            'Jemand hat eine Frage zu einer Präsentation.',
            'Fragen zu Präsentationen sind offen.',
          ),
          act: { label: 'Fragen beantworten', href: 'inbox' },
          since: oldest(open.map((row) => row.at)),
        },
      ]
    },
    async () => {
      if (installationIsNotTheirs || EMAIL_CONFIG.enabled) return []
      return [
        {
          id: 'mail',
          area: 'health',
          urgency: 'now',
          title: 'Es werden keine E-Mails verschickt.',
          detail: 'Einladungen und neue Passwörter kommen nicht an.',
          act: { label: 'Technik ansehen', href: 'health' },
        },
      ]
    },
    async () => {
      if (installationIsNotTheirs) return []
      const admins = await db.query.user.findMany({
        where: and(eq(user.active, true), eq(user.isSystemAdmin, true), userWorldFilter(viewer)),
        columns: { id: true },
      })
      if (admins.length !== 1) return []
      return [
        {
          id: 'one-admin',
          area: 'people',
          urgency: 'soon',
          title: 'Nur eine Person kann das Produkt verwalten.',
          detail: 'Fällt sie aus, kommt niemand mehr in diesen Bereich.',
          act: { label: 'Zweite Person bestimmen', href: 'people' },
        },
      ]
    },
    async () => {
      if (installationIsNotTheirs) return []
      const never = await db.query.user.findMany({
        where: and(
          eq(user.active, true),
          isNull(user.lastLoginAt),
          lt(user.createdAt, getDateDaysAgo(UNUSED_ACCESS_DAYS)),
          userWorldFilter(viewer),
        ),
        columns: { id: true },
      })
      if (never.length === 0) return []
      return [
        {
          id: 'unused-access',
          area: 'people',
          urgency: 'soon',
          title: people(
            never.length,
            'Eine Person hat ihren Zugang noch nie benutzt.',
            'Personen haben ihren Zugang noch nie benutzt.',
          ),
          act: { label: 'Neuen Link senden', href: 'people' },
        },
      ]
    },
    async () => {
      if (installationIsNotTheirs || !BRAND.features.pilotMeasurement) return []
      const config = await getSystemConfig()
      if (config.pilotBaselineIncidentsPerMonth !== null) return []
      return [
        {
          id: 'baseline',
          area: 'quality',
          urgency: 'soon',
          title: 'Die Werte von vor dem Start fehlen.',
          detail: 'Ohne sie lässt sich nicht zeigen, ob etwas besser geworden ist.',
          act: { label: 'Werte eintragen', href: 'impact' },
        },
      ]
    },
    async () => {
      const opened = await db.query.presentationLink.findMany({
        where: and(
          eq(presentationLink.isSimulated, world),
          isNull(presentationLink.revokedAt),
          gte(presentationLink.lastOpenedAt, getDateDaysAgo(7)),
        ),
        orderBy: [desc(presentationLink.lastOpenedAt)],
        columns: { id: true, recipient: true },
        limit: 3,
      })
      return opened.map((link): PreparedAction => ({
        id: `opened-${link.id}`,
        area: 'growth',
        urgency: 'soon',
        title: `${link.recipient} hat die Präsentation geöffnet.`,
        detail: 'Ein guter Moment, um nachzufragen.',
        act: { label: 'Präsentationen ansehen', href: 'presentations' },
      }))
    },
  ]
}

async function weekly(label: string, table: PgTable, at: AnyPgColumn, world: SQL): Promise<Trend> {
  const week = getDateDaysAgo(7)
  const [[now], [before]] = await Promise.all([
    db
      .select({ n: count() })
      .from(table)
      .where(and(gte(at, week), world)),
    db
      .select({ n: count() })
      .from(table)
      .where(and(gte(at, getDateDaysAgo(14)), lt(at, week), world)),
  ])
  return { label, now: now.n, before: before.n }
}

export async function loadOverview(viewer: AuthUser) {
  const [actions, trends] = await Promise.all([
    prepared(providers(viewer)),
    Promise.all([
      weekly(
        `Neue ${BRAND.clientTermPlural}`,
        resident,
        resident.createdAt,
        residentWorldFilter(viewer),
      ),
      weekly(
        'Einzüge',
        placement,
        placement.startDate,
        residentIdInWorld(viewer, placement.residentId),
      ),
      weekly(
        'Vorfälle gemeldet',
        incident,
        incident.createdAt,
        unitIdInWorld(viewer, incident.housingUnitId),
      ),
    ]),
  ])
  return { actions, trends }
}
