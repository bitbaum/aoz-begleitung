import { and, asc, desc, eq, exists, inArray } from 'drizzle-orm'
import type { Metadata } from 'next'
import { AccessHandout } from '@/components/residents/AccessHandout'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { requirePermission } from '@/lib/auth'
import { withoutAccess } from '@/lib/auth/claim-invites'
import { residentScopeFilter } from '@/lib/auth/site-access'
import { BRAND } from '@/lib/config/brand'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { accountIdentity, careAssignment, db, resident, sharedAuthUser } from '@/lib/db'
import { residentWorldFilter } from '@/lib/simulation/world'
import { residentName } from '@/lib/utils/resident-name'

export const metadata: Metadata = { title: 'Zugänge verteilen' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** Everybody in care who cannot open their own area yet, the viewer's own clients first. */
export default async function AccessPage({ searchParams }: Props) {
  const viewer = await requirePermission('residents:write')
  const params = await searchParams
  const shown = shownRows(params)
  const where = and(
    inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]),
    residentWorldFilter(viewer),
    residentScopeFilter(viewer) ?? undefined,
    withoutAccess(),
  )
  const isMine = exists(
    db
      .select({ id: careAssignment.id })
      .from(careAssignment)
      .where(and(eq(careAssignment.residentId, resident.id), eq(careAssignment.staffId, viewer.id))),
  )
  const [people, total] = await Promise.all([
    db
      .select({
        id: resident.id,
        code: resident.code,
        displayName: resident.displayName,
        email: sharedAuthUser.email,
      })
      .from(resident)
      .leftJoin(accountIdentity, eq(accountIdentity.residentId, resident.id))
      .leftJoin(sharedAuthUser, eq(sharedAuthUser.id, accountIdentity.sharedUserId))
      .where(where)
      .orderBy(desc(isMine), asc(resident.displayName), asc(resident.id))
      .limit(shown),
    db.$count(resident, where),
  ])

  return (
    <PageShell>
      <PageHeader
        title="Zugänge verteilen"
        description="Jede Person bekommt ihren eigenen Link. Wer keine E-Mail-Adresse hat, scannt den Code auf dem Blatt mit dem Handy."
        backHref="/residents"
        backLabel={BRAND.clientTermPlural}
      />
      {people.length === 0 ? (
        <EmptyState title="Alle haben schon einen Zugang" />
      ) : (
        <>
          <AccessHandout
            isDemo={viewer.isSimulated}
            people={people.map((person) => ({
              id: person.id,
              name: residentName(person),
              hasEmail: Boolean(person.email && !person.email.endsWith('.invalid')),
            }))}
          />
          <ShowMore
            path="/residents/access"
            params={params}
            shown={people.length}
            total={total}
          />
        </>
      )}
    </PageShell>
  )
}
