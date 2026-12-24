import { desc, eq } from 'drizzle-orm'
import type { InboxItem } from '@bitbaum/adminkit'
import type { AuthUser } from '@/lib/auth'
import { hasModule } from '@/lib/config/brand'
import { presentationOf } from '@/lib/config/presentations'
import { COMPLAINT_SUBJECT_LABELS } from '@/lib/constants/labels'
import { complaint, db, presentationLink, presentationQuestion } from '@/lib/db'
import { viewerWorld } from '@/lib/simulation/world'

const SHOWN = 50

/**
 * What reaches the owner: questions from presentations, answered here, and
 * complaints about the organisation, answered on their own page. A complaint's
 * words are not repeated in a second place; the item says that one is there.
 */
export async function loadInbox(viewer: AuthUser): Promise<InboxItem[]> {
  const world = viewerWorld(viewer)
  const [questions, complaints] = await Promise.all([
    db
      .select({ question: presentationQuestion, link: presentationLink })
      .from(presentationQuestion)
      .innerJoin(presentationLink, eq(presentationLink.id, presentationQuestion.linkId))
      .where(eq(presentationLink.isSimulated, world))
      .orderBy(desc(presentationQuestion.createdAt))
      .limit(SHOWN),
    hasModule('complaints')
      ? db.query.complaint.findMany({
          where: eq(complaint.isSimulated, world),
          columns: { id: true, createdAt: true, subject: true, status: true },
          orderBy: [desc(complaint.createdAt)],
          limit: SHOWN,
        })
      : [],
  ])

  const items: InboxItem[] = [
    ...questions.map(({ question, link }) => ({
      id: question.id,
      receivedAt: question.createdAt.toISOString(),
      from: link.recipient,
      byline: `Zur Präsentation «${presentationOf(link.presentation)?.name ?? link.presentation}»`,
      kind: 'Frage',
      message: question.body,
      done: question.doneAt !== null,
      ...(question.email
        ? { replyTo: question.email, draft: question.reply ?? 'Guten Tag\n\n' }
        : {}),
      ...(question.reply && question.repliedAt
        ? { reply: { text: question.reply, at: question.repliedAt.toISOString() } }
        : {}),
    })),
    ...complaints.map((row) => ({
      id: row.id,
      receivedAt: row.createdAt.toISOString(),
      from: COMPLAINT_SUBJECT_LABELS[row.subject],
      kind: 'Beschwerde',
      done: row.status !== 'OPEN',
      act: { label: 'Beschwerden öffnen', href: '/complaints' },
    })),
  ]
  return items.sort(
    (a, b) => Number(a.done) - Number(b.done) || b.receivedAt.localeCompare(a.receivedAt),
  )
}
