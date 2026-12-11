import type { Metadata } from 'next'
import Link from 'next/link'
import { and, eq } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import {
  careerProfile as careerProfileTable,
  db,
  placement as placementTable,
  resident as residentTable,
} from '@/lib/db'
import { requireResidentCookie } from '@/lib/portal-auth'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import { PageHeader } from '@/components/ui/Page'
import { ResidentAvatar } from '@/components/portal/ResidentAvatar'
import { residentName } from '@/lib/utils/resident-name'
import { loadTurnBoard } from '@/lib/chores/board'
import { roundWhenText } from '@/lib/i18n/chore-turn-labels'
import { canSeeProfile, type ProfileViewer } from '@/lib/privacy/profile-visibility'
import { residentRelation } from '@/lib/privacy/resident-relation'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.roommates') }
}

/**
 * A housemate's or neighbour's profile, as far as they share it
 * (`canSeeProfile`: Niemand / Meine Mitbewohner*innen / Alle in meiner
 * Unterkunft). A flatmate always opens — their turns in the household are
 * the household's business — and their career headline and skills show only
 * when they chose `shareWithHousemates`. Someone from another flat in the same
 * building opens only if their setting reaches the building. Anyone else is a
 * 404. `residentRelation` never crosses worlds.
 */
export default async function RoommatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const residentCode = await requireResidentCookie('/portal')
  const { t, locale } = await getRequestTranslator()
  const tag = LOCALES[locale].intlTag

  const me = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    columns: { id: true },
    with: { placements: { where: eq(placementTable.status, 'ACTIVE'), limit: 1 } },
  })
  const placement = me?.placements[0]
  if (!me || !placement) redirect('/portal')
  if (id === me.id) redirect('/portal/profile')

  const [subject, relation] = await Promise.all([
    db.query.resident.findFirst({
      where: eq(residentTable.id, id),
      columns: { id: true, code: true, displayName: true, bio: true, profileVisibility: true },
      with: { photo: { columns: { updatedAt: true } } },
    }),
    residentRelation(me.id, id),
  ])
  if (!subject || !relation.sharesBuilding) notFound()

  const viewer: ProfileViewer = { kind: 'resident', residentId: me.id, ...relation }
  const shared = canSeeProfile(viewer, subject)
  // A neighbour who does not share their profile has nothing to show here.
  if (!relation.sharesUnit && !shared) notFound()
  // The name stays, as everywhere else in the household (chores, the flat):
  // only the bio and photo follow the setting. A neighbour reaching this
  // line shares their profile, so nothing is withheld from them.
  const person = subject

  const [board, career] = relation.sharesUnit
    ? await Promise.all([
        loadTurnBoard(placement.housingUnitId),
        db.query.careerProfile.findFirst({
          where: and(
            eq(careerProfileTable.residentId, id),
            eq(careerProfileTable.shareWithHousemates, true),
          ),
          columns: { headline: true, skills: true },
        }),
      ])
    : [null, null]
  const theirs =
    board?.rounds.filter((r) => r.status === 'OPEN' && r.assigned?.id === person.id) ?? []
  const skills = (career?.skills ?? []).filter(
    (skill): skill is string => typeof skill === 'string',
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title={residentName(person)}
        backHref="/portal/roommates"
        backLabel={t('nav.roommates')}
      />

      <div className="card flex items-start gap-4">
        <ResidentAvatar
          resident={person}
          photoVersion={shared ? subject.photo?.updatedAt : null}
          size="lg"
        />
        <div className="min-w-0">
          <p className="text-lg font-semibold text-ui-text">{residentName(person)}</p>
          {shared && person.bio ? (
            <>
              <p className="eyebrow mt-2">{t('roommate.about')}</p>
              <p className="text-sm text-ui-text mt-1 whitespace-pre-line">{person.bio}</p>
            </>
          ) : (
            !shared && <p className="text-sm text-ui-muted mt-2">{t('roommate.private')}</p>
          )}
        </div>
      </div>

      {/* What they do or want to do — only because they said housemates may see it. */}
      {career && (career.headline || skills.length > 0) ? (
        <div className="card">
          <h2 className="font-semibold text-ui-text mb-2">{t('roommate.work')}</h2>
          {career.headline ? <p className="text-sm text-ui-text">{career.headline}</p> : null}
          {skills.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {skills.map((skill) => (
                <li key={skill} className="chip chip-neutral">
                  {skill}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {board ? (
        <div className="card">
          <h2 className="font-semibold text-ui-text mb-3">{t('roommate.turns')}</h2>
          {theirs.length === 0 ? (
            <p className="text-sm text-ui-muted">{t('roommate.noTurns')}</p>
          ) : (
            <ul className="space-y-2">
              {theirs.map((round) => (
                <li key={round.id} className="flex flex-wrap justify-between gap-2 text-sm">
                  <Link
                    href={`/portal/chores/${round.taskId}`}
                    className="font-medium text-brand-primary hover:underline"
                  >
                    {round.taskTitle}
                  </Link>
                  <span className="text-ui-muted">
                    {roundWhenText(t, round, board.today, tag).text}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
