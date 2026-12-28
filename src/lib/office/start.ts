import { and, count, eq, ne, not } from 'drizzle-orm'
import type { PreparedAction } from '@bitbaum/adminkit'
import type { AuthUser } from '@/lib/auth'
import { withoutAccess } from '@/lib/auth/claim-invites'
import { BRAND, hasModule } from '@/lib/config/brand'
import { db, housingUnit, opportunity, resident, user } from '@/lib/db'
import {
  opportunityWorldFilter,
  residentWorldFilter,
  unitWorldFilter,
  userWorldFilter,
} from '@/lib/simulation/world'

export interface StartCounts {
  colleagues: number
  homes: number
  clients: number
  /** Clients who can open their portal. */
  onBoard: number
  positions: number
}

/**
 * What a new installation still needs, in the order somebody would do it.
 * Each step disappears by itself once the first one exists, so there is no
 * checklist to tick and nothing to dismiss.
 */
export function startSteps(counts: StartCounts): PreparedAction[] {
  const steps: (PreparedAction | false)[] = [
    counts.colleagues === 0 && {
      id: 'start-team',
      area: 'people',
      urgency: 'soon',
      title: 'Laden Sie Ihr Team ein.',
      detail: 'Jede Person bekommt einen Link und wählt ihr Passwort selbst.',
      act: { label: 'Team einladen', href: 'people' },
    },
    counts.homes === 0 && {
      id: 'start-homes',
      area: 'quality',
      urgency: 'soon',
      title: 'Erfassen Sie die erste Wohnung.',
      detail: 'Adresse und Plätze genügen für den Anfang.',
      act: { label: 'Wohnung erfassen', href: '/housing/new' },
    },
    counts.clients === 0 && {
      id: 'start-clients',
      area: 'customers',
      urgency: 'soon',
      title: `Laden Sie die Liste Ihrer ${BRAND.clientTermPlural}.`,
      detail: 'Ihre Excel-Datei genügt. Sie sehen alles, bevor etwas gespeichert wird.',
      act: { label: 'Liste laden', href: '/residents/import' },
    },
    counts.clients > 0 &&
      counts.onBoard === 0 && {
        id: 'start-access',
        area: 'customers',
        urgency: 'soon',
        title: 'Noch niemand kann das eigene Portal öffnen.',
        detail: 'Per E-Mail oder als Blatt mit einem Code, für viele auf einmal.',
        act: { label: 'Zugänge verteilen', href: '/residents/access' },
      },
    hasModule('integration') &&
      counts.positions === 0 && {
        id: 'start-positions',
        area: 'customers',
        urgency: 'soon',
        title: 'Es ist noch keine Stelle ausgeschrieben.',
        detail:
          'Sagen Sie Ja zu einem Vorschlag, oder fügen Sie die E-Mail einer Stellenbörse ein.',
        act: { label: 'Neue Stellen ansehen', href: '/opportunities/suggestions' },
      },
  ]
  return steps.filter((step): step is PreparedAction => step !== false)
}

export async function loadStartSteps(viewer: AuthUser): Promise<PreparedAction[]> {
  const [[colleagues], [homes], [clients], [onBoard], [positions]] = await Promise.all([
    db
      .select({ n: count() })
      .from(user)
      .where(and(eq(user.active, true), ne(user.id, viewer.id), userWorldFilter(viewer))),
    db.select({ n: count() }).from(housingUnit).where(unitWorldFilter(viewer)),
    db.select({ n: count() }).from(resident).where(residentWorldFilter(viewer)),
    db
      .select({ n: count() })
      .from(resident)
      .where(and(residentWorldFilter(viewer), not(withoutAccess()))),
    db
      .select({ n: count() })
      .from(opportunity)
      .where(and(eq(opportunity.status, 'PUBLISHED'), opportunityWorldFilter(viewer))),
  ])
  return startSteps({
    colleagues: colleagues.n,
    homes: homes.n,
    clients: clients.n,
    onBoard: onBoard.n,
    positions: positions.n,
  })
}
