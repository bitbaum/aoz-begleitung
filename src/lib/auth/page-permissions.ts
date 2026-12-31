/**
 * Which permission opens which staff page, so that a link can know before
 * anybody presses it. The page itself still decides (`requirePermission`);
 * `page-permissions.test.ts` reads every page and fails when the two disagree.
 *
 * Most particular first: the first pattern that fits an address answers.
 * `*` stands for one part of the address. A page missing here asks for no
 * permission beyond being signed in.
 */
const PAGE_PERMISSIONS: readonly (readonly [string, string])[] = [
  ['/activities/new', 'activities:write'],
  ['/activities/*/edit', 'activities:write'],
  ['/activities/sources', 'activities:read'],
  ['/activities', 'activities:read'],
  ['/ai-assistant', 'ai:assist'],
  ['/algorithm', 'dashboard:read'],
  ['/analytics', 'dashboard:read'],
  ['/approvals', 'clientFacts:read'],
  ['/chores/new', 'housing:read'],
  ['/chores/*', 'housing:read'],
  ['/chores', 'housing:read'],
  ['/complaints', 'complaints:read'],
  ['/directory', 'directory:read'],
  ['/events', 'events:read'],
  ['/housing/new', 'housing:write'],
  ['/housing/*/edit', 'housing:write'],
  ['/housing/*/spots', 'housing:write'],
  ['/housing/*', 'housing:read'],
  ['/housing', 'housing:read'],
  ['/incidents/new', 'incidents:write'],
  ['/incidents/*', 'incidents:read'],
  ['/incidents', 'incidents:read'],
  ['/inspections/mine', 'inspections:assigned'],
  ['/inspections', 'inspections:manage'],
  ['/learning', 'learning:read'],
  ['/maintenance/new', 'maintenance:write'],
  ['/maintenance/*', 'maintenance:read'],
  ['/maintenance', 'maintenance:read'],
  ['/manage/*', 'office:read'],
  ['/manage', 'office:read'],
  ['/marketplace', 'marketplace:read'],
  ['/matching', 'placements:write'],
  ['/messages/*', 'messages:desk'],
  ['/messages', 'messages:desk'],
  ['/move-ins', 'placements:read'],
  ['/opportunities/new', 'opportunities:write'],
  ['/opportunities/matching', 'opportunities:write'],
  ['/opportunities/suggestions', 'opportunities:write'],
  ['/opportunities/applications', 'opportunities:read'],
  ['/opportunities/partners', 'opportunities:read'],
  ['/opportunities/*/edit', 'opportunities:write'],
  ['/opportunities/*', 'opportunities:read'],
  ['/opportunities', 'opportunities:read'],
  ['/placements/*/checkin', 'residents:write'],
  ['/placements', 'placements:read'],
  ['/residents/new', 'residents:write'],
  ['/residents/access', 'residents:write'],
  ['/residents/import', 'import:write'],
  ['/residents/*/edit', 'residents:write'],
  ['/residents', 'residents:read'],
  ['/rules', 'housing:read'],
  ['/surveys/new', 'surveys:write'],
  ['/surveys/*', 'surveys:read'],
  ['/surveys', 'surveys:read'],
  ['/tandems/*/nachrichten', 'tandem:coordinate'],
  ['/tandems', 'tandem:coordinate'],
  ['/transfer-requests/complete', 'placements:write'],
  ['/transfer-requests', 'placements:write'],
]

const RULES = PAGE_PERMISSIONS.map(([pattern, permission]) => ({
  parts: pattern.split('/'),
  permission,
}))

/** The permission the page behind this address asks for, or null when it asks for none. */
export function permissionForHref(href: string): string | null {
  if (!href.startsWith('/')) return null
  const parts = href.split(/[?#]/)[0].split('/')
  const rule = RULES.find(
    ({ parts: wanted }) =>
      wanted.length === parts.length &&
      wanted.every((part, index) => part === '*' || part === parts[index]),
  )
  return rule?.permission ?? null
}

/** Every permission a staff page asks for, once. */
export const LINKED_PERMISSIONS: readonly string[] = [
  ...new Set(PAGE_PERMISSIONS.map(([, permission]) => permission)),
]
