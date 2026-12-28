/**
 * Auth route boundary definitions and pure match helpers.
 * Kept framework-agnostic for easy testing.
 */

// Deliberately the only import here, and deliberately a module that carries no
// landing COPY: this file is loaded by middleware on the edge.
import {
  LANDING_ROUTES,
  LOCALISED_LOGIN_ROUTES,
  MITMACHEN_ROUTES,
} from '@/lib/config/public-locales'

// Routes that require staff authentication.
//
// This list must cover EVERY page under `src/app/(admin)/`. It had drifted to
// eleven of nineteen: /rules, /learning, /marketplace, /events, /activities,
// /settings, /algorithm and /ai-assistant were reachable through middleware
// and stopped one layer later by the admin layout. Nothing leaked — the
// layout and every API route guard themselves — but a declared boundary that
// does not match the enforced one is how the /algorithm mismatch survived for
// months, and reading this list told you the wrong thing about the app.
//
// `route-boundaries.test.ts` now derives the expected set from the filesystem,
// so a new admin page fails the suite until it is listed here.
export const STAFF_ROUTES = [
  '/',
  '/activities',
  '/ai-assistant',
  '/algorithm',
  '/analytics',
  '/approvals',
  '/chores',
  '/complaints',
  '/events',
  '/housing',
  '/incidents',
  // ── S3 housing ops ── (`/inspections` also holds an inspector's own list)
  '/inspections',
  // Where requirePermission() lands a signed-in staff member whose role
  // cannot open a page. Staff-only: an anonymous visitor has no role to
  // explain, and belongs at /login.
  '/kein-zugriff',
  // A staff member's own sign-in methods (AccountKit's panel).
  '/konto',
  '/learning',
  '/maintenance',
  '/manage',
  '/marketplace',
  '/matching',
  '/messages',
  '/move-ins',
  '/opportunities',
  '/placements',
  '/residents',
  '/rules',
  '/surveys',
  '/transfer-requests',
  // S4 community: the directory and the tandem coordination (staff), and the
  // volunteer's own area — a staff-type session, filtered to TANDEM by its page.
  '/directory',
  '/tandems',
  '/freiwillig',
  '/api/messages',
  '/api/freiwillig',
  '/api/choices',
  '/api/export',
  '/api/import',
]

// Routes that require resident authentication
export const RESIDENT_ROUTES = [
  '/portal/preferences',
  '/portal/roommates',
  '/portal/report',
  '/portal/complaints',
  '/api/portal/complaints',
  '/portal/chores',
  '/portal/transfer',
  '/portal/expenses',
  '/portal/apartment',
  '/portal/profile',
  '/portal/surveys',
  // S4 community
  '/portal/directory',
  '/portal/tandem',
  '/api/portal/transfer',
  '/api/portal/report',
  '/api/portal/preferences',
  '/api/portal/satisfaction',
  '/api/portal/chores',
  '/api/portal/expenses',
  '/api/portal/settlements',
  '/api/portal/profile',
  '/api/portal/apartment',
  '/api/portal/residents',
  '/api/portal/messages',
  '/api/portal/tandem',
]

// Routes that remain public.
//
// Being listed here only means the middleware waves the request through — it
// does NOT make a page readable, because the layout above that page runs
// afterwards and can still redirect. `/algorithm` sat in this list for months
// while `(admin)/layout.tsx` bounced every signed-out visitor to /login, so the
// boundary the code declared and the boundary the app enforced disagreed.
// A page that is genuinely public belongs in the `(public)` route group, whose
// layout reads no session. `public-routes-reachable.test.ts` checks that.
export const PUBLIC_ROUTES = [
  '/login',
  '/register',
  // Where somebody who just registered begins; the page asks for the session itself.
  '/start',
  '/forgot-password',
  '/reset-password',
  '/claim',
  '/portal',
  '/portal/help',
  '/blog',
  '/changelog',
  '/roadmap',
  // Where AI is used and what it sends — readable BEFORE anyone logs in, by
  // whoever is deciding whether to trust this product with people's data.
  '/ki-datenschutz',
  // Who runs the site and what it does with personal data.
  '/impressum',
  '/datenschutz',
  // S4: the public tandem registration, in every public language.
  ...MITMACHEN_ROUTES,
  // The landing page, in every language it comes in. `/` rewrites to the
  // German one for anonymous visitors, so it must be reachable without a
  // session — and each is also a real URL of its own.
  //
  // Spread from the locale list rather than typed out: a language added there
  // and forgotten here renders a finished page that middleware bounces to the
  // login form. Not hypothetical — `public-routes-reachable.test.ts` failed on
  // exactly that when `/[lang]/willkommen` was added.
  ...LANDING_ROUTES,
  // Each job in the team, step by step: part of the landing page, so public.
  '/arbeit',
  // The sign-in page in the other public languages (`/en/login`, `/fr/login`).
  // Spread for the same reason as the landing pages above.
  ...LOCALISED_LOGIN_ROUTES,
  // A partner organisation's no-account link (strategy §3.8). The token in
  // the path is the whole credential; the page and its form-assist route
  // resolve it themselves and answer an unknown or revoked one alike.
  '/partner',
  '/api/partner',
  // A presentation given by personal link; the id in the path is the credential.
  '/praesentation',
  '/api/auth',
  '/api/health',
  '/api/cron',
  // ── S5 platform ── The /demo door (404 unless DEMO_ACCESS_CODE is set; its
  // own access code and rate limit gate it) and the unsubscribe page + its
  // one-click endpoint (a signed token, no login: RFC 8058).
  '/demo',
  '/api/demo',
  '/abmelden',
  '/api/notifications/unsubscribe',
]

/** The landing page a stranger sees at the bare domain. */
export const LANDING_ROUTE = '/willkommen'

/** The password page: what a stranger sees there while the site is private. */
export const PRIVATE_FRONT_ROUTE = '/demo'

/** The pages that present the product or invite strangers in. */
const SHOWCASE_ROUTES = [
  ...LANDING_ROUTES,
  ...MITMACHEN_ROUTES,
  '/arbeit',
  '/blog',
  '/changelog',
  '/roadmap',
]

/** Making an account and beginning with it. While the site is private, its password comes first. */
const JOIN_ROUTES = ['/register', '/start'] as const

/** The one of these pages an address names; also what the password form may lead on to. */
export function joinRoute(path: unknown): (typeof JOIN_ROUTES)[number] | null {
  return JOIN_ROUTES.find((route) => route === path) ?? null
}

/** Closed to a stranger while the site is private. Sign-in, personal links and legal pages never are. */
export function isShowcaseRoute(pathname: string): boolean {
  return SHOWCASE_ROUTES.some((route) => matchesRoute(pathname, route))
}

/**
 * What the product's own address should do, by who is asking.
 *
 * It used to answer every stranger with a login form, which says nothing except
 * "you are not welcome yet". Now:
 *
 *  - staff continue to their dashboard, which is what `/` has always been;
 *  - a resident goes to the portal, because someone who already lives here does
 *    not need to be sold the product they use;
 *  - everyone else gets the landing page, REWRITTEN rather than redirected, so
 *    the URL stays the bare domain instead of turning into /willkommen.
 *
 * Extracted as a pure function so the decision is testable on its own. Inside
 * the middleware it would only be reachable by constructing a NextRequest, and
 * an untested branch here means strangers, residents or staff silently landing
 * on the wrong side of the product.
 */
export type RootDestination =
  { kind: 'staff-dashboard' } | { kind: 'redirect'; to: string } | { kind: 'rewrite'; to: string }

/**
 * The parameter is `hasVALIDStaffSession`, not `hasStaffSession`, and the
 * difference is the whole bug it was written to end.
 *
 * This used to be answered from cookie PRESENCE. A staff cookie that had
 * expired — or been signed with a secret that has since rotated — still sent
 * `/` to the dashboard, the dashboard bounced to /login, and the landing page
 * became permanently unreachable for that browser: every visit repeated the
 * loop, because nothing ever cleared the dead credential. The product's own
 * address answered "you are not welcome yet" to someone who had simply been
 * away too long, and no amount of navigating could escape it.
 *
 * Presence is not a session. The caller must verify before asking.
 */
export function destinationForRoot({
  hasValidStaffSession,
  hasResidentSession,
  isPrivate = false,
}: {
  hasValidStaffSession: boolean
  hasResidentSession: boolean
  isPrivate?: boolean
}): RootDestination {
  // Staff wins when someone holds both: it is the bigger surface, and the nav
  // offers the switch.
  if (hasValidStaffSession) return { kind: 'staff-dashboard' }
  if (hasResidentSession) return { kind: 'redirect', to: '/portal' }
  return { kind: 'rewrite', to: isPrivate ? PRIVATE_FRONT_ROUTE : LANDING_ROUTE }
}

export function matchesRoute(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`)
}

/**
 * Public routes that are public as ONE page, not as a subtree.
 *
 * `/portal` is the portal's own entry: anonymous visitors land there and are
 * sent on to sign in. Matched as a prefix it made every `/portal/...` page
 * public at the middleware, so the proxy returned before it ever asked
 * `requiresResidentAuth`, and every page entry in RESIDENT_ROUTES was dead
 * config. Each page still redirected on its own, so nothing leaked, but the
 * declared boundary and the enforced one disagreed (found 2026-11-12). Its
 * public children (`/portal/help`) are listed by name.
 */
const EXACT_PUBLIC_ROUTES: ReadonlySet<string> = new Set(['/portal'])

export function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some((route) =>
    EXACT_PUBLIC_ROUTES.has(route) ? pathname === route : matchesRoute(pathname, route),
  )
}

export function requiresStaffAuth(pathname: string): boolean {
  if (pathname === '/') return true
  return STAFF_ROUTES.some((route) => route !== '/' && matchesRoute(pathname, route))
}

export function requiresResidentAuth(pathname: string): boolean {
  return RESIDENT_ROUTES.some((route) => matchesRoute(pathname, route))
}
