import type { Metadata } from 'next'
import Link from 'next/link'
import { and, eq } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import { db, placement as placementTable, resident as residentTable } from '@/lib/db'
import { requireResidentCookie } from '@/lib/portal-auth'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import { PageHeader } from '@/components/ui/Page'
import { ResidentAvatar } from '@/components/portal/ResidentAvatar'
import { residentName } from '@/lib/utils/resident-name'
import { loadTurnBoard } from '@/lib/chores/board'
import { roundWhenText } from '@/lib/i18n/chore-turn-labels'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.roommates') }
}

/**
 * A flatmate's profile, as flatmates may see it: name, photo, their own words
 * (unless they keep their profile private), and what they are on right now.
 * Only for someone living in the same flat — anyone else is a 404.
 */
export default async function RoommatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const residentCode = await requireResidentCookie('/portal')
  const { t, locale } = await getRequestTranslator()
  const tag = LOCALES[locale].intlTag

  const viewer = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    columns: { id: true },
    with: { placements: { where: eq(placementTable.status, 'ACTIVE'), limit: 1 } },
  })
  const placement = viewer?.placements[0]
  if (!viewer || !placement) redirect('/portal')
  if (id === viewer.id) redirect('/portal/profile')

  const flatmate = await db.query.placement.findFirst({
    where: and(
      eq(placementTable.residentId, id),
      eq(placementTable.housingUnitId, placement.housingUnitId),
      eq(placementTable.status, 'ACTIVE'),
    ),
    columns: {},
    with: {
      resident: {
        columns: {
          id: true,
          code: true,
          displayName: true,
          bio: true,
          profileVisibility: true,
        },
        with: { photo: { columns: { updatedAt: true } } },
      },
    },
  })
  if (!flatmate) notFound()
  const person = flatmate.resident

  const board = await loadTurnBoard(placement.housingUnitId)
  const theirs = board.rounds.filter((r) => r.status === 'OPEN' && r.assigned?.id === person.id)
  const shared = person.profileVisibility !== 'PRIVATE'

  return (
    <div className="space-y-6">
      <PageHeader
        title={residentName(person)}
        backHref="/portal/roommates"
        backLabel={t('nav.roommates')}
      />

      <div className="card flex items-start gap-4">
        <ResidentAvatar resident={person} photoVersion={person.photo?.updatedAt} size="lg" />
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
    </div>
  )
}
