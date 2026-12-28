import { and, asc, desc, eq, isNull } from 'drizzle-orm'
import { growthToday, type GrowthEvent, type Prospect } from '@bitbaum/adminkit/growth'
import type { AuthUser } from '@/lib/auth'
import { publicSiteUrl } from '@/lib/config/app-url'
import { promisedLetter } from '@/lib/config/call-guide'
import { FIRST_PROSPECT, letter } from '@/lib/config/growth'
import { db, growthEvent, growthProspect, presentationLink } from '@/lib/db'
import { DEMO_SUBJECT } from '@/lib/simulation/demo-answers'

/** What the reader needs to get in: the address and the password, or null while there is none. */
export function demoDoor() {
  return { site: publicSiteUrl(), password: process.env.DEMO_ACCESS_CODE?.trim() || null }
}

export async function prospects(): Promise<Prospect[]> {
  const rows = await db.query.growthProspect.findMany({ orderBy: [asc(growthProspect.createdAt)] })
  return [
    FIRST_PROSPECT,
    ...rows.map((row, index): Prospect => ({
      id: row.id,
      organisation: row.organisation,
      segment: 'housing',
      region: '',
      language: 'de',
      contact: {
        role: row.contactRole,
        ...(row.contactName ? { name: row.contactName } : {}),
        ...(row.email ? { email: row.email } : {}),
      },
      signals: [],
      why: row.why ?? '',
      hook: '',
      ask: '',
      order: index + 1,
    })),
  ]
}

async function events(): Promise<Map<string, GrowthEvent[]>> {
  const rows = await db.query.growthEvent.findMany({ orderBy: [asc(growthEvent.at)] })
  const bySubject = new Map<string, GrowthEvent[]>()
  for (const row of rows) {
    const subject = `prospect:${row.prospectId}`
    const event: GrowthEvent = {
      subject,
      kind: row.kind as GrowthEvent['kind'],
      at: row.at.toISOString(),
      ...(row.data ? { data: row.data } : {}),
    }
    bySubject.set(subject, [...(bySubject.get(subject) ?? []), event])
  }
  return bySubject
}

/** Who to write to today, with the letter ready, and where everybody stands. */
export async function loadGrowth(viewer: AuthUser) {
  const [list, log, links] = await Promise.all([
    prospects(),
    events(),
    db.query.presentationLink.findMany({
      where: and(eq(presentationLink.isSimulated, false), isNull(presentationLink.revokedAt)),
      orderBy: [desc(presentationLink.createdAt)],
      columns: { id: true, recipient: true },
    }),
  ])
  const door = demoDoor()
  const values = (prospect: Prospect, learned?: string) => {
    const link = links.find((row) => row.recipient === prospect.organisation)
    return {
      ...door,
      name: learned ?? prospect.contact.name ?? '',
      sender: viewer.name,
      presentation: link ? `${door.site}/praesentation/${link.id}` : null,
    }
  }
  const today = growthToday({
    prospects: list,
    events: log,
    now: new Date(),
    draft: (prospect, step, learned) => letter(step, values(prospect, learned)),
  })
  return {
    ...today,
    /** Owed since the last call, by prospect. */
    promised: new Map(
      today.views.flatMap(({ prospect, state }) => {
        const mail = promisedLetter(state, values(prospect, state.name))
        return mail ? [[prospect.id, mail] as const] : []
      }),
    ),
    /** The notes of the calls, oldest first, as the state's own `calls`. */
    said: new Map(
      [...log].map(([subject, list]) => [
        subject.replace('prospect:', ''),
        list
          .filter((event) => event.kind === 'called')
          .map((event) => String(event.data?.note ?? '')),
      ]),
    ),
  }
}

/** What visitors of the demo answered at the end of a walkthrough, newest first. */
export async function demoAnswers() {
  const rows = await db.query.growthEvent.findMany({
    where: eq(growthEvent.prospectId, DEMO_SUBJECT),
    orderBy: [desc(growthEvent.at)],
    limit: 50,
  })
  return rows.map((row) => ({
    id: row.id,
    at: row.at,
    role: String(row.data?.role ?? ''),
    answer: String(row.data?.answer ?? ''),
    text: String(row.data?.text ?? ''),
  }))
}
