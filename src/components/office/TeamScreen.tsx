import { asc, count, eq } from 'drizzle-orm'
import { ClaimLinkButton } from '@/components/admin/ClaimLinkButton'
import { HandoverForm } from '@/components/admin/HandoverForm'
import { ViewAsButton } from '@/components/admin/ViewAsButton'
import { FoldSection } from '@/components/ui/FoldSection'
import { SectionHeader } from '@/components/ui/Page'
import type { AuthUser } from '@/lib/auth'
import { hasPermission, isExternalRole } from '@/lib/auth/role-policy'
import { ROLE_LABELS, SCOPE_LABELS, SETTINGS_LABELS, SYSTEM_ADMIN_LABEL } from '@/lib/constants'
import { careAssignment, db, user } from '@/lib/db'
import { EMAIL_CONFIG } from '@/lib/email/config'
import { userIdInWorld, userWorldFilter } from '@/lib/simulation/world'
import { formatDate } from '@/lib/utils'
import { AccessButton, ColleagueForm } from './ColleagueForm'
import { InviteForm } from './InviteForm'

function loadTeam(viewer: AuthUser) {
  return db.query.user.findMany({
    where: userWorldFilter(viewer),
    // Never `code`: it signs its owner in without a password, so even an
    // administrator's page does not carry it. Left out of the query, not of
    // the markup, because the payload is what leaks.
    columns: {
      id: true,
      name: true,
      role: true,
      scope: true,
      isSystemAdmin: true,
      active: true,
      lastLoginAt: true,
    },
    with: { account: { columns: { email: true, passwordHash: true } } },
    orderBy: [asc(user.name)],
  })
}

type Colleague = Awaited<ReturnType<typeof loadTeam>>[number]

function Summary({ person, lastSeen }: { person: Colleague; lastSeen: boolean }) {
  return (
    <span className="block min-w-0 flex-1">
      <span className="block font-medium text-ui-text">{person.name}</span>
      <span className="block text-sm text-ui-muted">
        {[
          ROLE_LABELS[person.role] ?? person.role,
          isExternalRole(person.role) ? null : SCOPE_LABELS[person.scope],
          person.isSystemAdmin ? SYSTEM_ADMIN_LABEL : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {lastSeen && (
        <span className="block text-sm text-ui-muted">
          {person.lastLoginAt
            ? `${SETTINGS_LABELS.lastSeen} ${formatDate(person.lastLoginAt)}`
            : SETTINGS_LABELS.neverLoggedIn}
        </span>
      )}
    </span>
  )
}

/**
 * Who works here: invite, change a role, hand out a new link, end an access.
 * The demo Admin sees the simulated team and none of the controls.
 */
export async function TeamScreen({ viewer }: { viewer: AuthUser }) {
  const canManage = hasPermission(viewer, 'users:manage')
  const [team, load] = await Promise.all([
    loadTeam(viewer),
    db
      .select({ staffId: careAssignment.staffId, n: count() })
      .from(careAssignment)
      .where(userIdInWorld(viewer, careAssignment.staffId))
      .groupBy(careAssignment.staffId),
  ])
  const caseload = new Map(load.map((row) => [row.staffId, row.n]))
  const colleagues = team.filter((person) => person.active && !isExternalRole(person.role))
  const external = team.filter((person) => person.active && isExternalRole(person.role))
  const former = team.filter((person) => !person.active)

  return (
    <div className="space-y-8">
      {canManage && (
        <FoldSection title="Jemanden einladen" hint="Die Person erhält einen Link per E-Mail.">
          {!EMAIL_CONFIG.enabled && (
            <p className="alert-warning" role="alert">
              {SETTINGS_LABELS.emailWarning}
            </p>
          )}
          <InviteForm />
        </FoldSection>
      )}

      <section aria-labelledby="team-colleagues" className="space-y-3">
        <h2 id="team-colleagues" className="text-lg font-semibold text-ui-text">
          Kolleg*innen ({colleagues.length})
        </h2>
        <ul className="sheet">
          {colleagues.map((person) => (
            <li key={person.id}>
              {canManage ? (
                <details className="group">
                  <summary className="sheet-row cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                    <Summary person={person} lastSeen={canManage} />
                    <span className="text-sm font-medium text-action">Ändern</span>
                  </summary>
                  <div className="space-y-5 border-t border-ui-border bg-ui-subtle px-4 py-5 sm:px-5">
                    <ColleagueForm
                      id={person.id}
                      name={person.name}
                      role={person.role}
                      scope={person.scope}
                      isSystemAdmin={person.isSystemAdmin}
                      isSelf={person.id === viewer.id}
                      caseload={caseload.get(person.id) ?? 0}
                    />
                    {person.id !== viewer.id && (
                      <div className="flex flex-wrap items-start gap-2 border-t border-ui-border pt-4">
                        <ViewAsButton userId={person.id} name={person.name} />
                        {!person.account?.passwordHash && (
                          <ClaimLinkButton userId={person.id} name={person.name} />
                        )}
                        {!person.account?.email && (
                          <HandoverForm userId={person.id} name={person.name} />
                        )}
                      </div>
                    )}
                  </div>
                </details>
              ) : (
                <div className="sheet-row">
                  <Summary person={person} lastSeen={canManage} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {external.length > 0 && (
        <section className="space-y-3">
          <SectionHeader
            title={`Externe (${external.length})`}
            description="Inspektor*innen und Tandem-Freiwillige. Sie sehen nur ihre eigenen Aufträge."
          />
          <ul className="sheet">
            {external.map((person) => (
              <li key={person.id} className="sheet-row">
                <Summary person={person} lastSeen={canManage} />
                {canManage && <AccessButton id={person.id} name={person.name} active />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {former.length > 0 && (
        <FoldSection title={`Ohne Zugang (${former.length})`}>
          <ul className="divide-y divide-ui-border">
            {former.map((person) => (
              <li
                key={person.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <Summary person={person} lastSeen={canManage} />
                {canManage && <AccessButton id={person.id} name={person.name} active={false} />}
              </li>
            ))}
          </ul>
        </FoldSection>
      )}
    </div>
  )
}
