/**
 * Who may do what — three orthogonal facts, never one.
 *
 * `role`          WHICH CARE DOMAIN a person is staffed for. 1:1 with CareRole.
 * `scope`         HOW WIDE their view is: their own domain, or all of them.
 * `isSystemAdmin` MAY THEY RECONFIGURE the product: invite staff, settings,
 *                 import. Not implied by seeing everything.
 *
 * These were a single enum, and the real AOZ team could not be described by it.
 * A Betreuerin who ALSO sees every client could not be expressed; the only way to say
 * that was to make the account ADMIN, which erased its actual domain and handed it the
 * settings page as a side effect. The Jobcoach and the Freiwilligenarbeit
 * coordinator work one domain each.
 *
 * This used to end "There is no Leitung." — false, corrected 2026-08-31. AOZ
 * was recruiting a Programmleiter*in and a Teamleiter*in Betreuung for the
 * pilot this product is named after; only THOSE THREE PEOPLE have no lead.
 * A Teamleiter*in is BETREUUNG + ALL_DOMAINS + not isSystemAdmin, so the split
 * already expresses it — do NOT add a LEITUNG role for it.
 *
 * Ask each axis exactly one question and the team describes itself:
 *   Betreuerin (all domains)     BETREUUNG          + ALL_DOMAINS
 *   Jobcoach                     JOBCOACH           + OWN_DOMAIN
 *   Freiwilligenarbeit coord.    FREIWILLIGENARBEIT + OWN_DOMAIN
 *
 * This file answers "MAY they?". What a role's working day looks like — the
 * desk it lands on, its dashboard order, its hero queue, its dossier tab — is
 * `lib/config/roles.ts`, keyed by the same `StaffRole`. A desk only ever
 * ORDERS what these permissions allow; it never grants anything.
 *
 * `isSystemAdmin` grants EVERY permission and the reach of ALL_DOMAINS
 * (`effectiveScope`). Administering the product is not a care domain, but the
 * person who administers it must be able to open everything they configure.
 * No ROLE, and no scope, grants a system permission — that still holds.
 */

import { BRAND } from '@/lib/config/brand'
import { isOwnJob, worksAs } from '@/lib/config/desks'
import { isPermissionOn } from '@/lib/config/modules'

export type StaffRole =
  | 'ADMIN'
  | 'BETREUUNG'
  | 'SOZIALARBEIT'
  | 'JOBCOACH'
  | 'FREIWILLIGENARBEIT'
  | 'LIEGENSCHAFTEN'
  | 'INSPEKTION'
  | 'TANDEM'

export const STAFF_ROLES: readonly StaffRole[] = [
  'ADMIN',
  'BETREUUNG',
  'SOZIALARBEIT',
  'JOBCOACH',
  'FREIWILLIGENARBEIT',
  'LIEGENSCHAFTEN',
  'INSPEKTION',
  'TANDEM',
] as const

export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(value)
}

// ── S3 housing ops ──
/**
 * External inspectors (electricians, the move-out check, fire safety). They are
 * contractors, not colleagues: they open the inspections ASSIGNED TO THEM and
 * the address of the unit, and nothing else — no residents, no other unit, no
 * dashboard. So the role is not on the team invite form (Liegenschaften
 * creates them from /inspections), no scope or system flag ever widens it, and
 * its one verb is held by nobody else — an all-domains Betreuerin must not get
 * a "Meine Inspektionen" entry she has no inspections behind.
 */
export const CONTRACTOR_ROLE = 'INSPEKTION' as const satisfies StaffRole
export const CONTRACTOR_PERMISSIONS = ['inspections:assigned'] as const

/**
 * The EXTERNAL roles: people who are not colleagues — the contractor who
 * inspects units (S3) and the vetted tandem volunteer (S4). One rule covers
 * both (`hasPermission`): an external account holds exactly its own role's
 * verbs, whatever its row says about scope, system administration or the demo
 * world, and nobody else — not administration, not ALL_DOMAINS — ever holds
 * an external verb. The only place either role is special-cased.
 */
export const EXTERNAL_ROLES = ['INSPEKTION', 'TANDEM'] as const satisfies readonly StaffRole[]

export function isExternalRole(role: StaffRole): boolean {
  return (EXTERNAL_ROLES as readonly string[]).includes(role)
}

/**
 * The roles colleagues hold — every role but the external ones. Invariants
 * about "every staff member" (everyone reads the dashboard, holds a desk,
 * administration holds every verb) are about these.
 */
export const EMPLOYEE_ROLES: readonly StaffRole[] = STAFF_ROLES.filter(
  (role) => !isExternalRole(role),
)
/** Running inspections: the queue, scheduling, inspector accounts. */
const INSPECTIONS_MANAGE = 'inspections:manage'

/**
 * Roles a NEW account may be given.
 *
 * ADMIN is excluded: it is the old all-in-one value, kept only so live JWTs
 * and existing rows keep resolving. Anything it used to grant is now `scope`
 * and `isSystemAdmin`, which can be given to any role. A kind of work that
 * another role covers here is not a job anybody can be invited to.
 */
export const ASSIGNABLE_STAFF_ROLES: readonly StaffRole[] = STAFF_ROLES.filter(
  // Neither external role is a colleague: inspector accounts come from an
  // inspector claim link, volunteer accounts from activating a vetted volunteer.
  (role) => role !== 'ADMIN' && !isExternalRole(role) && isOwnJob(role),
)

export const STAFF_SCOPES = ['OWN_DOMAIN', 'ALL_DOMAINS'] as const
export type StaffScopeId = (typeof STAFF_SCOPES)[number]

export function isStaffScope(value: string): value is StaffScopeId {
  return (STAFF_SCOPES as readonly string[]).includes(value)
}

/**
 * Everything a permission question needs about the person asking.
 *
 * A bare role is no longer enough to answer "may they?", so the type makes
 * that impossible to forget: every call site must hand over the whole subject.
 * The compiler finds them, which is the same reason `displayName` is required
 * rather than optional on resident-shaped types.
 */
export interface StaffCapabilities {
  role: StaffRole
  scope: StaffScopeId
  isSystemAdmin: boolean
  /** A demo persona of the simulated world (`User.isSimulated`). See SIMULATED_WITHHELD. */
  isSimulated?: boolean
}

/**
 * Configuring the product. Held by NOBODY unless explicitly granted.
 *
 * Kept out of ROLE_PERMISSIONS on purpose: no care domain implies the right to
 * invite colleagues or import a spreadsheet, and bundling them is what made
 * every oversight grant also a systems grant.
 */
export const SYSTEM_ADMIN_PERMISSIONS = [
  'users:manage',
  'system:configure',
  'import:write',
] as const

/**
 * Reading and answering complaints about the organisation itself.
 *
 * Held by NO care role, and — this is the part that matters — not by
 * `ALL_DOMAINS` either. Every other permission widens with oversight, because
 * seeing every domain is the point of that axis. This one must not, because
 * the person with oversight over every domain is one of the people a complaint
 * can be ABOUT. A grievance channel whose reader may be its subject is not a
 * grievance channel.
 *
 * Named separately from SYSTEM_ADMIN_PERMISSIONS even though `isSystemAdmin`
 * is what grants both today. They are different jobs: configuring the product
 * and hearing a complaint against staff. AOZ runs a central Beschwerdestelle
 * that is deliberately independent of the site team, and when a real person
 * fills that seat here they should get these two verbs without also being
 * handed the settings page — which is the whole lesson of retiring ADMIN.
 */
export const COMPLAINT_PERMISSIONS = ['complaints:read', 'complaints:respond'] as const

/**
 * Opening the back office (/manage). Held by a system administrator alone,
 * like the system permissions, and unlike them also by the demo Admin: the
 * back office is part of what is shown to people. Everything it can CHANGE
 * asks for `users:manage` or `system:configure`, which a persona never holds.
 */
export const OFFICE_PERMISSIONS = ['office:read'] as const

const OPERATIONAL = [
  'dashboard:read',
  'residents:read',
  'residents:write',
  'housing:read',
  'housing:write',
  'placements:read',
  'placements:write',
  'incidents:read',
  'incidents:write',
  'maintenance:read',
  'maintenance:write',
  'learning:read',
  'learning:write',
  'export:read',
  'marketplace:read',
  'marketplace:moderate',
  'events:read',
  'events:write',
  // Every role may READ the directory — Betreuung fields "is there anything I
  // could point them at?" at the kitchen table, not at a desk. Curating it is
  // separate, and belongs to the integration roles below.
  'opportunities:read',
  // Same rule, same reason, for the catalogue of external offers. It used to
  // ride on `residents:write`, which meant the two roles who exist to point
  // people at sport, language and community offers — JOBCOACH and
  // FREIWILLIGENARBEIT — were the two who could not open the page.
  'activities:read',
  // Drafting help — a CV, a reference, a listing, a note. Held by every care
  // role, and named rather than borrowed.
  //
  // It rode on `residents:write` for the same bad reason `activities:read`
  // did, and with a worse symptom: the two roles who write the most prose in
  // this product (a Jobcoach's CVs and references, a Freiwilligenarbeit
  // coordinator's listings) were the two the nav hid it from. Meanwhile
  // /api/ai/chat and /api/ai/form-assist checked only that you were signed in,
  // so the boundary the nav declared and the one the API enforced disagreed —
  // the same defect as the old /algorithm mismatch. One permission now governs
  // the page, the nav and both routes.
  'ai:assist',
] as const

/**
 * Career documents — a CV, a certificate, a reference someone can show an
 * employer.
 *
 * Deliberately NOT part of OPERATIONAL, which BETREUUNG inherits whole.
 * Housing operations is running a house: keys, quiet hours, who is in which
 * room. Someone's CV is not a housing fact, and this product's rule everywhere
 * else is the minimum access the work requires. The roles whose work is
 * literally about what a person can show an employer get it; the role that
 * runs the building does not.
 *
 * Leitung gets both, as it gets everything.
 */
const CAREER_DOCUMENTS_READ = 'documents:read'
const CAREER_DOCUMENTS_WRITE = 'documents:write'

/**
 * The resident's own channel to their support — and the same reasoning as
 * career documents, from the other end.
 *
 * A `MessageThread` belongs to one resident and the other side is always
 * STAFF. It is where somebody writes what is wrong at home, in their own
 * words, to the people responsible for their housing. That is Betreuung and
 * Sozialarbeit's correspondence; it is not a job-coaching or volunteering
 * fact, and a coach who needs to know something about a client has the
 * dossier, the incident list and the person themselves.
 *
 * Both message surfaces had NO permission check at all — the inbox took none,
 * the thread took `requireStaffAuth()` — so every staff member could read
 * every conversation. `residents:read` does not fix that: all four care roles
 * hold it, so gating on it would have been a check that nobody fails.
 *
 * The Jobcoach and the Freiwilligenarbeit coordinator answer residents
 * directly through a conversation of their own (`messages:desk`), which never
 * shows them this one.
 */
const MESSAGES_READ = 'messages:read'

/**
 * Conversations addressed to one's own desk. The client's job coach and the
 * volunteering coordinator each have one with their own clients; the
 * household conversation stays behind `messages:read`.
 * @see config/message-desks.ts
 */
const MESSAGES_DESK = 'messages:desk'

/**
 * Opening the queue of facts clients entered about their own admin life.
 *
 * This permission only says "you have a queue at all". WHICH facts a person
 * sees, and for which clients, is decided per fact kind against the care seats
 * they hold — `lib/client-facts/policy.ts`. So the Jobcoach holds this and
 * sees permits for the clients they coach, never their insurance and never a
 * client they do not hold.
 *
 * A single grant here would have been the mistake: "the care team may see the
 * client's facts" reads as reasonable and hands a Jobcoach the list of doctors
 * somebody visits. Not `residents:read` either — all four care roles hold
 * that, so gating on it is a check nobody fails, which is the exact error made
 * on the messages pages.
 *
 * LIEGENSCHAFTEN is absent: running the building is not a reason to hold
 * anyone's health insurance.
 */
const CLIENT_FACTS_READ = 'clientFacts:read'

/**
 * Answering a household's proposals, and curating the rule catalogue.
 *
 * ⚠️ EVERY governance action took `requireStaffAuth()` — signed in, nothing
 * more. So any staff member could confirm a house decision, create or archive
 * an AOZ rule, or close voting, including two roles that cannot even see
 * /rules in their navigation. The menu honoured a boundary the code did not,
 * which is the same defect the message and maintenance surfaces shipped with.
 *
 * The dashboard tile for it was gated on `housing:read`, with a comment saying
 * it rode there "not by a governance-specific permission that does not exist".
 * That was fair when `housing:read` implied a care role. It stopped being fair
 * the day LIEGENSCHAFTEN was added: the Liegenschaften lead holds `housing:read` because the role
 * runs the building stock, and it silently handed that role the queue for confirming
 * decisions — the queue where SAFETY and NON-DISCRIMINATION topics land,
 * precisely because those must never be settled by a vote.
 *
 * So the permission now exists. READING the rule book stays on `housing:read`
 * — the Liegenschaften lead should know the rules of a house they run. Answering the people who
 * live there is a different job.
 */
const GOVERNANCE_CONFIRM = 'governance:confirm'

/**
 * Anonymous surveys to clients (AOZ Wohnen+ "Leben in der AOZ Wohnung").
 *
 * `surveys:read` sees AGGREGATES only — no permission in this product shows a
 * single response, because no table holds one that points at a person. That
 * is why reading results is not sensitive in the way `messages:read` is.
 * `surveys:write` creates, sends and closes: sending reaches many residents at
 * once, so it stays with the two roles whose work is the person's wellbeing
 * at home. Neither is part of OPERATIONAL, so LIEGENSCHAFTEN — which builds
 * nothing on OPERATIONAL anyway — and the integration roles hold neither.
 */
const SURVEYS_READ = 'surveys:read'
const SURVEYS_WRITE = 'surveys:write'

// ── S2 career ──
/**
 * Reading a client's career profile: goals, languages, experience and the
 * support level they chose. The integration roles, Betreuung and Sozialarbeit
 * hold it; Liegenschaften does not — running a building is no reason to read
 * someone's career. The client's own consent setting still decides whether
 * the profile is shown (`lib/career/access.ts`); this only says who may ask.
 * Their CV FILES and generating a CV stay on `documents:read`.
 */
const CAREER_READ = 'career:read'

// ── S4 community ──
//
// The directory (B12): every role may READ it — "which dentist speaks
// Tigrinya?" is asked at every desk. Curating it belongs to the care roles,
// not to Liegenschaften.
//
// Tandem (B15): `tandem:coordinate` vets volunteers, suggests pairs and ends a
// tandem — the volunteering coordination's job. `tandem:own` is the ONLY verb
// a TANDEM account holds: its own tandems, the first name and what the client
// chose to share. A TANDEM account never reaches anything else — not through
// a role list, not through ALL_DOMAINS, not through isSystemAdmin (see
// `hasPermission`), and `getCurrentUser()` does not even return it as staff.
const DIRECTORY_READ = 'directory:read'
const DIRECTORY_WRITE = 'directory:write'
const TANDEM_COORDINATE = 'tandem:coordinate'
const TANDEM_OWN = 'tandem:own'
const S4_DIRECTORY_CURATORS = [DIRECTORY_READ, DIRECTORY_WRITE] as const

export function isVolunteerRole(role: StaffRole): boolean {
  return role === 'TANDEM'
}

export const ROLE_PERMISSIONS = {
  // Legacy. Equivalent to BETREUUNG; what made it special now lives in `scope`
  // and `isSystemAdmin`, which the migration set on every existing ADMIN row.
  ADMIN: [
    ...OPERATIONAL,
    CAREER_DOCUMENTS_READ,
    CAREER_DOCUMENTS_WRITE,
    'opportunities:write',
    'activities:write',
    MESSAGES_READ,
    MESSAGES_DESK,
    CLIENT_FACTS_READ,
    GOVERNANCE_CONFIRM,
    SURVEYS_READ,
    SURVEYS_WRITE,
    CAREER_READ,
    ...S4_DIRECTORY_CURATORS,
    TANDEM_COORDINATE,
  ],
  BETREUUNG: [
    ...OPERATIONAL,
    MESSAGES_READ,
    MESSAGES_DESK,
    CLIENT_FACTS_READ,
    GOVERNANCE_CONFIRM,
    SURVEYS_READ,
    SURVEYS_WRITE,
    CAREER_READ,
    ...S4_DIRECTORY_CURATORS,
  ],
  SOZIALARBEIT: [
    'dashboard:read',
    'residents:read',
    'residents:write',
    'housing:read',
    'incidents:read',
    'incidents:write',
    'learning:read',
    'learning:write',
    'export:read',
    'marketplace:read',
    'events:read',
    'events:write',
    'opportunities:read',
    'opportunities:write',
    'activities:read',
    'activities:write',
    'ai:assist',
    CAREER_DOCUMENTS_READ,
    CAREER_DOCUMENTS_WRITE,
    MESSAGES_READ,
    MESSAGES_DESK,
    CLIENT_FACTS_READ,
    GOVERNANCE_CONFIRM,
    SURVEYS_READ,
    SURVEYS_WRITE,
    CAREER_READ,
    ...S4_DIRECTORY_CURATORS,
  ],
  JOBCOACH: [
    'dashboard:read',
    'residents:read',
    // READ, never write. Logging an incident and working the conflict ladder
    // stay with Betreuung and Sozialarbeit — this is only "is something
    // currently wrong with the person I am coaching".
    //
    // The old boundary was survivable because staff shared a corridor: you
    // overheard that a household was in trouble. `Begleitung im regulären
    // Wohnraum` removes exactly that, spreading residents across apartments
    // nobody but their Betreuer visits. The pilot's own night-shift profile
    // expects staff to spot "herausfordernde Situationen frühzeitig", which
    // cannot be done by the two roles that cannot see any situation at all.
    'incidents:read',
    'learning:read',
    'learning:write',
    'opportunities:read',
    'opportunities:write',
    'activities:read',
    'activities:write',
    'ai:assist',
    CAREER_DOCUMENTS_READ,
    CAREER_DOCUMENTS_WRITE,
    // Permits only, and only for clients they hold — see policy.ts.
    CLIENT_FACTS_READ,
    CAREER_READ,
    MESSAGES_DESK,
    ...S4_DIRECTORY_CURATORS,
  ],
  /**
   * Runs the buildings, not a caseload.
   *
   * The first role staffed for no CARE DOMAIN at all. `role` answers "which
   * care domain am I staffed for?", and the honest answer here is none —
   * the Liegenschaften lead is responsible for the housing stock: which flats exist, who is
   * placed where, what is broken. The all-domains Betreuerin supports
   * PEOPLE about their housing, and holds their HOUSING care seats. Those
   * are two jobs, and giving both the same role said they were one.
   *
   * `residents:write` IS granted (2026-10-01, operator decision): the Liegenschaften
   * lead takes in new tenants — creates the person and places them — so
   * intake must not wait on a care role being free. Preferences and care
   * work stay with care; this is about getting someone a bed.
   *
   * What this role does NOT get, and each omission is deliberate:
   *   `messages:read`    — a resident writing to "die Betreuung" is writing to
   *                        their Betreuer*in, not to the person who owns the
   *                        building.
   *   `learning:*`, `opportunities:*`, `activities:*` — integration work.
   *   `marketplace`, `events` — community life, not the fabric of the house.
   *
   * `incidents:read` IS granted, read-only, for the same reason JOBCOACH and
   * FREIWILLIGENARBEIT have it: somebody placing a person into a flat needs to
   * see that a conflict is live in it. Logging and working the ladder stays
   * with Betreuung and Sozialarbeit.
   */
  LIEGENSCHAFTEN: [
    'dashboard:read',
    // You cannot run a house without knowing who lives in it.
    'residents:read',
    // Intake: a new tenant is created by whoever gives them the bed.
    'residents:write',
    'housing:read',
    'housing:write',
    'placements:read',
    'placements:write',
    'maintenance:read',
    'maintenance:write',
    'incidents:read',
    // Drafting help. About writing prose, not about clients — this role describes
    // units and maintenance work like everyone else describes their own.
    'ai:assist',
    INSPECTIONS_MANAGE,
    DIRECTORY_READ,
  ],
  FREIWILLIGENARBEIT: [
    'dashboard:read',
    'residents:read',
    // Same reason as JOBCOACH above: read-only sight of an active conflict,
    // for someone placing this person into a shared activity.
    'incidents:read',
    'learning:read',
    'learning:write',
    'marketplace:read',
    'marketplace:moderate',
    'events:read',
    'events:write',
    'opportunities:read',
    'opportunities:write',
    'activities:read',
    'activities:write',
    // Read only: a volunteering coordinator may need to see a reference
    // before placing someone, but the CV is the job coach's working document.
    'ai:assist',
    CAREER_DOCUMENTS_READ,
    CAREER_READ,
    MESSAGES_DESK,
    ...S4_DIRECTORY_CURATORS,
    TANDEM_COORDINATE,
  ],
  // An external contractor. Its verbs only. @see EXTERNAL_ROLES
  INSPEKTION: [...CONTRACTOR_PERMISSIONS],
  // A vetted volunteer. One verb. @see "S4 community" above.
  TANDEM: [TANDEM_OWN],
} as const

export type StaffPermission =
  | (typeof ROLE_PERMISSIONS)[StaffRole][number]
  | (typeof SYSTEM_ADMIN_PERMISSIONS)[number]
  | (typeof COMPLAINT_PERMISSIONS)[number]
  | (typeof OFFICE_PERMISSIONS)[number]

/**
 * The narrowest possible subject, derived rather than named.
 *
 * Used only where a page renders in the instant between session expiry and the
 * redirect that replaces it. That render previously defaulted to ADMIN — it
 * showed EVERYTHING to a session that had just ended. Showing the least is the
 * safe direction to be wrong in.
 */
export const NARROWEST_CAPABILITIES: StaffCapabilities = {
  role: ASSIGNABLE_STAFF_ROLES.reduce((a, b) =>
    ROLE_PERMISSIONS[a].length <= ROLE_PERMISSIONS[b].length ? a : b,
  ),
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
}

/**
 * What EVERY role holds, and therefore the most that can be granted without
 * knowing which role a subject is. All reads — not a coincidence, and the
 * reason this is the right answer for a session that has just ended.
 *
 * ⚠️ `NARROWEST_CAPABILITIES` picks the role with the FEWEST permissions, and
 * fewest is not narrowest: a short list can still contain writes. That was
 * survivable while the shortest role happened to be an integration one, and
 * stopped being survivable when LIEGENSCHAFTEN arrived with three permissions
 * and `housing:write` among them — the stand-in for an expired session would
 * have rendered as somebody who may create housing. The count never expressed
 * the intent; this does.
 */
const UNIVERSAL_PERMISSIONS: readonly string[] = EMPLOYEE_ROLES.map(
  (role) => ROLE_PERMISSIONS[role] as readonly string[],
).reduce((a, b) => a.filter((permission) => b.includes(permission)))

/**
 * The widest real account: sees every domain and may configure the product.
 *
 * Note it does NOT use the legacy ADMIN role — that is the point of the split.
 * "Widest" is now a combination anyone can be given, not a role only one
 * person can hold.
 */
export const WIDEST_CAPABILITIES: StaffCapabilities = {
  role: 'BETREUUNG',
  scope: 'ALL_DOMAINS',
  isSystemAdmin: true,
}

/**
 * Verbs only an external role holds (`inspections:assigned`, `tandem:own`).
 * Derived from the role lists, so a new external verb cannot be forgotten.
 */
const EXTERNAL_PERMISSIONS: readonly string[] = EXTERNAL_ROLES.flatMap(
  (role) => ROLE_PERMISSIONS[role] as readonly string[],
)

/**
 * Every permission the product knows: each role's verbs, plus system and
 * complaint permissions. This is what `isSystemAdmin` holds.
 */
export const ALL_PERMISSIONS: readonly StaffPermission[] = Array.from(
  new Set<StaffPermission>([
    ...EMPLOYEE_ROLES.flatMap((role) => ROLE_PERMISSIONS[role] as readonly StaffPermission[]),
    ...SYSTEM_ADMIN_PERMISSIONS,
    ...COMPLAINT_PERMISSIONS,
    ...OFFICE_PERMISSIONS,
  ]),
  // An administrator is neither an inspector nor a volunteer.
).filter((permission) => !EXTERNAL_PERMISSIONS.includes(permission))

/**
 * The reach a subject actually has. System administration reaches every
 * domain — the person who configures the product must be able to open every
 * file it holds — whatever the stored `scope` says.
 *
 * Applied once, where the session is built (`getCurrentUser`), so every
 * `scope === 'ALL_DOMAINS'` question downstream gets the same answer.
 */
export function effectiveScope(subject: {
  scope: StaffScopeId
  isSystemAdmin: boolean
}): StaffScopeId {
  return subject.isSystemAdmin ? 'ALL_DOMAINS' : subject.scope
}

export function hasAllDomainReach(subject: StaffCapabilities): boolean {
  return effectiveScope(subject) === 'ALL_DOMAINS'
}

export function canRoleAccess(allowedRoles: StaffRole[], currentRole: StaffRole): boolean {
  return allowedRoles.includes(currentRole)
}

/** Held by the role itself, or by the work it covers in this organisation. */
export function grantsPermission(role: StaffRole, permission: string): boolean {
  return worksAs(role).some((work) =>
    (ROLE_PERMISSIONS[work] as readonly string[]).includes(permission),
  )
}

// ── S5 platform ──
/**
 * What a demo persona (`/demo`, `User.isSimulated`) never holds, whatever its
 * role or admin flag: the system permissions. Staff accounts, the algorithm
 * weights and imports are the REAL organisation's configuration and are not
 * split by world, and /demo is opened by one shared access code — so the Admin
 * persona sees everything in the simulated world but cannot invite, deactivate
 * or hand out claim links for real colleagues. No new permission is added for
 * S5: issuing a client's claim link rides on `residents:write`.
 */
export const SIMULATED_WITHHELD: readonly string[] = [...SYSTEM_ADMIN_PERMISSIONS]

/**
 * May this person do this?
 *
 * Each axis answers its own question and nothing else:
 *  - `isSystemAdmin` holds every permission; a system or complaint
 *    permission is granted by it ALONE, never by a role or a scope;
 *  - ALL_DOMAINS works every seat, so it holds every domain's verbs;
 *  - otherwise the answer is their own domain's verbs.
 */
export function hasPermission(subject: StaffCapabilities, permission: string): boolean {
  // A module this operator does not have is nobody's to open.
  if (!isPermissionOn(permission, BRAND.modules)) return false
  // External roles (inspector, volunteer) hold their own role's verbs and
  // nothing else — checked FIRST, so neither a stored ALL_DOMAINS nor an
  // isSystemAdmin flag on such a row can widen it. And no colleague holds an
  // external verb, so a coordinator cannot "be" a volunteer, nor an
  // all-domains Betreuerin an inspector. @see EXTERNAL_ROLES
  if (isExternalRole(subject.role)) return grantsPermission(subject.role, permission)
  if (EXTERNAL_PERMISSIONS.includes(permission)) return false
  // The expired-session stand-in gets the intersection of every role, never
  // its own role's list. Compared by identity because it is a singleton and
  // every call site passes it through unchanged (`user ?? NARROWEST`); a
  // spread copy falls back to the role, which is the older, wider behaviour.
  if (subject === NARROWEST_CAPABILITIES) {
    return UNIVERSAL_PERMISSIONS.includes(permission)
  }

  // ── S5 platform ── A demo persona never configures the REAL organisation.
  if (subject.isSimulated && SIMULATED_WITHHELD.includes(permission)) return false

  // Administration holds everything, including the two kinds no role holds.
  if (subject.isSystemAdmin) {
    return (ALL_PERMISSIONS as readonly string[]).includes(permission)
  }

  if ((SYSTEM_ADMIN_PERMISSIONS as readonly string[]).includes(permission)) {
    return false
  }

  // Checked HERE, above the role and scope logic, for the same reason system
  // permissions are: falling through would let the `ALL_DOMAINS` branch below
  // grant it, and oversight over every domain must not include reading
  // complaints that may name the person holding it.
  if ((COMPLAINT_PERMISSIONS as readonly string[]).includes(permission)) {
    return false
  }
  if ((OFFICE_PERMISSIONS as readonly string[]).includes(permission)) return false

  if (grantsPermission(subject.role, permission)) return true

  // Seeing every domain means working every seat — a Betreuerin covering the
  // whole house records learning and reads a CV like the coach would.
  if (hasAllDomainReach(subject)) {
    return EMPLOYEE_ROLES.some((role) => grantsPermission(role, permission))
  }

  return false
}
