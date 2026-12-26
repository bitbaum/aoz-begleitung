/**
 * Navigation configuration - SSOT for all nav items and icons
 */

import { LEARNING_AREA_NAME } from './learning'
import { APPLICATIONS_REVIEW_PATH } from './opportunities'

import {
  Home,
  Users,
  Building2,
  Puzzle,
  Heart,
  BarChart3,
  AlertTriangle,
  Settings,
  Lightbulb,
  ClipboardList,
  ArrowRightLeft,
  UserCog,
  Bot,
  CalendarDays,
  CalendarClock,
  ScrollText,
  CircleHelp,
  UserPlus,
  HousePlus,
  Wallet,
  Vote,
  MoreHorizontal,
  MessageSquare,
  GraduationCap,
  ShoppingBag,
  HandHeart,
  Handshake,
  Inbox,
  ListChecks,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { BRAND, isAvailable, type BrandFeatures } from '@/lib/config/brand'
import { hasPermission, type StaffCapabilities, type StaffPermission } from '@/lib/auth/role-policy'

export const NAV_ICONS: Record<string, LucideIcon> = {
  home: Home,
  inbox: Inbox,
  users: Users,
  building: Building2,
  puzzle: Puzzle,
  heart: Heart,
  chart: BarChart3,
  alert: AlertTriangle,
  wrench: Settings,
  brain: Lightbulb,
  clipboard: ClipboardList,
  transfer: ArrowRightLeft,
  settings: UserCog,
  bot: Bot,
  calendar: CalendarDays,
  scroll: ScrollText,
  help: CircleHelp,
  'user-plus': UserPlus,
  'house-plus': HousePlus,
  wallet: Wallet,
  vote: Vote,
  more: MoreHorizontal,
  message: MessageSquare,
  learning: GraduationCap,
  shop: ShoppingBag,
  event: CalendarClock,
  volunteer: HandHeart,
  opportunities: Handshake,
  survey: ListChecks,
}

export interface NavItem {
  href: string
  icon: keyof typeof NAV_ICONS
  label: string
  permission?: StaffPermission
}

/**
 * System destinations — settings, algorithm docs, help. ONE definition,
 * rendered by the UserMenu dropdown (desktop) and the drawer's bottom
 * section (mobile). Deliberately not part of the megamenu: they are about
 * the tool, not the daily work, and they were the overflow that used to
 * clutter the header row on wide screens.
 */
export const SYSTEM_LINKS: NavItem[] = [
  // The back office: team, figures, presentations, the audit trail.
  { href: '/manage', icon: 'settings', label: 'Verwaltung', permission: 'office:read' },
  // Complaints about the organisation. A system link, not a mission area: it is
  // deliberately outside the care groups, because the care team cannot see it.
  { href: '/complaints', icon: 'alert', label: 'Beschwerden', permission: 'complaints:read' },
  // A utility OVER the work, not one of the mission areas — the same kind of
  // thing as the algorithm docs and settings it now sits beside. It was also
  // costing 128px of a bar that did not have them: measured on a 1440px
  // laptop the nav needed 954px and had 865, so two entries sat behind a
  // horizontal scroll that people do not find. One click away, and the
  // mission areas fit.
  { href: '/ai-assistant', icon: 'bot', label: 'KI-Assistent', permission: 'ai:assist' },
  // Read-only methodology docs — visible to every staff role that sees a
  // compatibility score (i.e. all of them), matching the page's own guard.
  { href: '/algorithm', icon: 'brain', label: 'Algorithmus', permission: 'dashboard:read' },
  { href: '/portal/help', icon: 'help', label: 'Hilfe' },
  // Every staff member's own sign-in methods: password, passkeys, second factor.
  { href: '/konto', icon: 'settings', label: 'Anmeldung & Sicherheit' },
]

export function visibleSystemLinks(viewer: StaffCapabilities): NavItem[] {
  return SYSTEM_LINKS.filter(
    (item) =>
      isAvailable(item.href) && (!item.permission || hasPermission(viewer, item.permission)),
  )
}

/**
 * Admin routes that exist but are deliberately NOT navigation destinations.
 *
 * The rule "every page under (admin) is reachable from the nav" is what stops
 * pages becoming undiscoverable, so the exceptions must be listed here and
 * argued for rather than silently tolerated — the same treatment
 * PORTAL_NAV_HIDDEN_ROUTES gives the portal.
 *
 * `/kein-zugriff` is somewhere you are SENT, never somewhere you go: putting
 * "Kein Zugriff" in a menu would be absurd, and a nav entry that 100% of
 * roles can reach would defeat the page's own purpose.
 */
export const ADMIN_NAV_EXCLUDED_ROUTES = ['/kein-zugriff'] as const

export interface MegaMenuDropdownItem {
  href: string
  icon: keyof typeof NAV_ICONS
  label: string
  desc: string
  permission?: StaffPermission
  feature?: keyof BrandFeatures
  /** Other routes this item stands for, so it stays highlighted there. */
  activeFor?: readonly string[]
}

export type MegaMenuGroup =
  | {
      label: string
      href: string
      icon: string
      permission?: StaffPermission
      /** People waiting on the viewer, rendered as a count. Set per request. */
      badge?: number | null
      /**
       * Other routes this entry stands for, so it stays highlighted there — a
       * single entry for a catalogue that spans two pages.
       */
      activeFor?: readonly string[]
    }
  | { label: string; items: MegaMenuDropdownItem[] }

/**
 * The staff landing page: everything waiting on this person, across areas.
 *
 * It was called "Dashboard", which named the layout rather than the job. What
 * the page actually answers is "who is waiting for me?" — an application, a
 * Freigabe, a message, a transfer request — so it is named for that, and it is
 * the one destination that carries a number. @see lib/inbox/waiting.ts
 */
export const INBOX_HREF = '/'
export const INBOX_LABEL = 'Eingang'

/** One entry for every place a person can go. @see config/catalogue.ts */
export const CATALOGUE_LABEL = 'Einsatzplätze & Angebote'

/** Attach the waiting count to the Eingang entry; other entries are untouched. */
export function withInboxBadge(groups: MegaMenuGroup[], count: number | null): MegaMenuGroup[] {
  return groups.map((group) =>
    'href' in group && group.href === INBOX_HREF ? { ...group, badge: count } : group,
  )
}

// The staff navigation. It renders as a vertical panel (`AdminSidebar`), so
// there is no width budget to fit — but there IS an attention budget, and the
// grouping below is spent on that. Deliberately not "Soziales" anywhere: the
// resident form has its own "Soziales" section (that person's social factors),
// and two same-named things on one screen confuse staff.
export const MEGAMENU_GROUPS: MegaMenuGroup[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // PERSON-CENTRED (decided 2026-09-24). The product began as housing
  // placement and grew into accompanying a person — work, volunteering,
  // learning, living together, a roof. The nav used to be sorted by DATA TYPE
  // (Wohnen, Gemeinschaft, Konflikte, Integration…), which made staff translate
  // their question into our filing system. It is now sorted by the two
  // questions staff actually arrive with:
  //
  //   1. "Who is waiting for me?"            → Eingang (the one number)
  //   2. "How is this person doing?"         → Klient*innen
  //
  // and then the three things staff maintain FOR people: places to go
  // (Einsatzplätze & Angebote), a roof (Wohnen), living together
  // (Zusammenleben). Seven entries at most, fewer for every specialist role.
  // ─────────────────────────────────────────────────────────────────────────
  { href: INBOX_HREF, icon: 'inbox', label: INBOX_LABEL, permission: 'dashboard:read' },
  {
    // Everything that is about the PERSON. "Lernen & Beruf" lives here, not
    // with the listings: it is a record of what people have done — progress
    // per person — and a coach opens it to ask about people, not about places.
    label: BRAND.clientTermPlural,
    items: [
      // "Alle …", not "Klient*innen" again: an item whose label repeats its own
      // group reads as a broken menu, and gives the reader nothing to choose by.
      {
        href: '/residents',
        icon: 'users',
        label: `Alle ${BRAND.clientTermPlural}`,
        desc: 'Übersicht & Dossiers',
        permission: 'residents:read',
      },
      {
        href: '/residents/new',
        icon: 'user-plus',
        label: `Neue*r ${BRAND.clientTerm}`,
        desc: 'Person erfassen',
        permission: 'residents:write',
      },
      // Angaben Klient*innen have entered themselves, awaiting a first look.
      {
        href: '/approvals',
        icon: 'clipboard',
        label: 'Freigaben',
        desc: 'Selbst erfasste Angaben prüfen',
        permission: 'clientFacts:read',
      },
      {
        href: '/learning',
        icon: 'learning',
        label: LEARNING_AREA_NAME,
        desc: 'Kurse, Sprachtests & Nachweise pro Person',
        permission: 'learning:read',
      },
      // Anonymous surveys TO clients — about the people, so filed with them.
      // Audiences are the saved groups from "Alle Klient*innen".
      {
        href: '/surveys',
        icon: 'survey',
        label: 'Umfragen',
        desc: `Anonyme Umfragen an ${BRAND.clientTermPlural}`,
        permission: 'surveys:read',
      },
    ],
  },
  // ONE catalogue of places a person can go: jobs, internships, volunteering
  // and the external activities offered in the portal. They were three entries
  // (Lernen & Beruf, Einsatzplätze, Aktivitäten) sharing one board switcher,
  // so staff had to know our data model to find an offer. The two pages keep
  // their own routes — an activity has no applicants and no seats — but share
  // one tab strip (config/catalogue.ts) and this one entry, which stays
  // highlighted on both.
  //
  // A group since 2026-10-01, because the catalogue grew a second question:
  // "where does everybody stand?". Review used to be scattered over the
  // Eingang and every listing's «Wer ist unterwegs»; «Bewerbungen» is the one
  // place it happens. Named for what each item IS — the places, and the
  // applications to them.
  {
    label: CATALOGUE_LABEL,
    items: [
      {
        href: '/opportunities',
        icon: 'opportunities',
        label: 'Alle Einsatzplätze',
        desc: 'Stellen, Praktika, Freiwilligenarbeit & Aktivitäten',
        permission: 'opportunities:read',
        activeFor: ['/activities'],
      },
      {
        href: APPLICATIONS_REVIEW_PATH,
        icon: 'clipboard',
        label: 'Bewerbungen',
        desc: 'Wer wartet, wer ist unterwegs',
        permission: 'opportunities:read',
      },
    ],
  },
  {
    // The roof: units, the placement decision, moves and repairs. Matching
    // lives here now — "which home fits this person?" is a housing decision,
    // and it was the one housing verb filed under the people.
    label: 'Wohnen',
    items: [
      {
        href: '/housing',
        icon: 'building',
        label: 'Unterkünfte',
        desc: 'Alle Wohneinheiten',
        permission: 'housing:read',
      },
      {
        href: '/housing/new',
        icon: 'house-plus',
        label: 'Neue Unterkunft',
        desc: 'Einheit hinzufügen',
        permission: 'housing:write',
      },
      {
        href: '/matching',
        icon: 'puzzle',
        label: 'Matching',
        desc: 'Passende Unterkunft finden',
        permission: 'placements:write',
      },
      {
        href: '/placements',
        icon: 'clipboard',
        label: 'Platzierungen',
        desc: 'Aktive Belegung',
        permission: 'placements:read',
      },
      {
        href: '/transfer-requests',
        icon: 'transfer',
        label: 'Verlegungsanfragen',
        desc: 'Anfragen prüfen & genehmigen',
        permission: 'placements:write',
      },
      {
        href: '/maintenance',
        icon: 'wrench',
        label: 'Wartung',
        desc: 'Reparaturen & Meldungen',
        permission: 'maintenance:read',
      },
      // ── S3 housing ops ── a vacated room's inspection, periodic checks and
      // the newcomer's checklist: the work a move sets in motion.
      {
        href: '/inspections',
        icon: 'survey',
        label: 'Inspektionen',
        desc: 'Abnahmen & periodische Kontrollen',
        permission: 'inspections:manage',
      },
      {
        href: '/move-ins',
        icon: 'clipboard',
        label: 'Einzüge',
        desc: 'Einzugs-Checklisten',
        permission: 'placements:read',
      },
    ],
  },
  {
    // "Gemeinschaft" and "Konflikte" were two groups about one thing: how the
    // people in a house get on. Conflicts first, because they are the work;
    // the rest is what keeps them rare.
    label: 'Zusammenleben',
    items: [
      {
        href: '/incidents',
        icon: 'alert',
        label: 'Vorfälle',
        desc: 'Konflikte & Meldungen',
        permission: 'incidents:read',
      },
      {
        href: '/rules',
        icon: 'scroll',
        label: 'Regeln',
        desc: 'Hausregeln & Beschlüsse',
        permission: 'housing:read',
      },
      {
        href: '/chores',
        icon: 'calendar',
        label: 'Aufgaben',
        desc: 'Haushaltsaufgaben & Rotation',
        permission: 'housing:read',
      },
      {
        href: '/events',
        icon: 'event',
        label: 'Veranstaltungen',
        desc: 'Hausversammlungen & Events',
        permission: 'events:read',
      },
      {
        href: '/marketplace',
        icon: 'shop',
        label: 'Marktplatz',
        desc: `Sachen & Hilfe unter ${BRAND.clientTermPlural}`,
        permission: 'marketplace:read',
      },
    ],
  },
  // Top level, not filed under one area: /analytics renders the viewer's OWN
  // domain KPIs, so filing it under housing mislabels it for everyone else.
  { href: '/analytics', icon: 'chart', label: 'Statistiken', permission: 'dashboard:read' },
  { href: '/messages', icon: 'message', label: 'Nachrichten', permission: 'messages:desk' },
  // ── S3 housing ops ── an external inspector's entire navigation. Held by the
  // contractor role alone (role-policy.ts CONTRACTOR_PERMISSIONS).
  {
    href: '/inspections/mine',
    icon: 'survey',
    label: 'Meine Inspektionen',
    permission: 'inspections:assigned',
  },
  // ── S4 community ── the people and places around a client.
  {
    label: 'Netzwerk',
    items: [
      {
        href: '/directory',
        icon: 'building',
        label: 'Adressverzeichnis',
        desc: 'Ämter, Praxen, Versicherungen, Partner',
        permission: 'directory:read',
      },
      {
        href: '/tandems',
        icon: 'volunteer',
        label: 'Tandems',
        desc: 'Freiwillige prüfen, Paare vorschlagen',
        permission: 'tandem:coordinate',
      },
    ],
  },
]

/** A tab in the staff phone bar. */
export interface StaffTabItem {
  href: string
  icon: string
  /** One word: five tabs share 390px. */
  shortLabel: string
  activeFor?: readonly string[]
  badge?: number | null
}

/**
 * What a staff member's phone bar may hold, most needed first. The first four
 * the person may open become the tabs, so a Jobcoach gets Einsatzplätze where
 * Betreuung gets Wohnen, with no list per role to keep in step.
 */
const STAFF_TAB_PREFERENCE: ReadonlyArray<{ href: string; shortLabel: string }> = [
  { href: INBOX_HREF, shortLabel: INBOX_LABEL },
  { href: '/inspections/mine', shortLabel: 'Inspektionen' },
  { href: '/residents', shortLabel: 'Menschen' },
  { href: '/messages', shortLabel: 'Chat' },
  { href: '/housing', shortLabel: 'Wohnen' },
  { href: '/opportunities', shortLabel: 'Angebote' },
  { href: '/maintenance', shortLabel: 'Wartung' },
  { href: '/incidents', shortLabel: 'Vorfälle' },
]
const STAFF_TAB_COUNT = 4

/** The phone tabs for a viewer whose groups were already filtered. */
export function staffTabItems(groups: MegaMenuGroup[]): StaffTabItem[] {
  const open = new Map(
    groups
      .flatMap((group): Array<Omit<StaffTabItem, 'shortLabel'>> =>
        'items' in group ? group.items : [group],
      )
      .map((entry) => [entry.href, entry] as const),
  )
  return STAFF_TAB_PREFERENCE.flatMap(({ href, shortLabel }) => {
    const entry = open.get(href)
    if (!entry) return []
    return [
      {
        href,
        shortLabel,
        icon: entry.icon,
        activeFor: entry.activeFor,
        badge: entry.badge,
      },
    ]
  }).slice(0, STAFF_TAB_COUNT)
}

/**
 * The tandem volunteer's own area. Not part of the staff groups: a volunteer
 * is not staff, and nothing here may lead into the staff side.
 */
export function volunteerNav(unread: number): (StaffTabItem & { label: string })[] {
  return [
    {
      href: '/freiwillig',
      icon: 'volunteer',
      label: 'Meine Tandems',
      shortLabel: 'Tandems',
    },
    {
      href: '/freiwillig/nachrichten',
      icon: 'message',
      label: 'Nachrichten',
      shortLabel: 'Nachrichten',
      activeFor: ['/freiwillig/tandem'],
      badge: unread > 0 ? unread : null,
    },
    { href: '/freiwillig/konto', icon: 'settings', label: 'Mein Konto', shortLabel: 'Konto' },
  ]
}

function itemVisible(item: MegaMenuDropdownItem, viewer: StaffCapabilities): boolean {
  if (!isAvailable(item.href)) return false
  if (item.permission && !hasPermission(viewer, item.permission)) return false
  if (item.feature && !BRAND.features[item.feature]) return false
  return true
}

export function visibleMegaMenuGroups(viewer: StaffCapabilities): MegaMenuGroup[] {
  return MEGAMENU_GROUPS.flatMap((group): MegaMenuGroup[] => {
    if ('href' in group) {
      if (group.permission && !hasPermission(viewer, group.permission)) return []
      return [group]
    }
    const items = group.items.filter((item) => itemVisible(item, viewer))
    if (items.length === 0) return []

    // One survivor is a LINK, not an accordion.
    //
    // `AdminSidebar.test.tsx` has forbidden one-item accordions since the
    // sidebar shipped — but only for ADMIN, the one viewer for whom no group is
    // ever near-empty. Walked live on 2026-09-03, the Jobcoach had THREE:
    // "Klient*innen" holding only "Alle Klient*innen", "Konflikte" holding only
    // "Vorfälle", and "Wohnen" holding only "Statistiken". The Freiwilligenarbeit coordinator had the same.
    // A rule enforced against the one role it cannot fire for is not enforced.
    //
    // The item's own label wins, because it names the destination — "Vorfälle"
    // rather than a "Konflikte" heading you must open to discover holds exactly
    // Vorfälle. The permission travels with it so the flattened entry keeps the
    // same boundary it had inside the group.
    if (items.length === 1) {
      const [only] = items
      return [
        {
          label: only.label,
          href: only.href,
          icon: only.icon,
          permission: only.permission,
          ...(only.activeFor ? { activeFor: only.activeFor } : {}),
        },
      ]
    }

    return [{ ...group, items }]
  })
}

// =============================================================================
// PORTAL NAV (resident-facing)
// =============================================================================

/**
 * The resident portal's information architecture: BY LIFE AREA.
 *
 * Decided 2026-12-08 by the owner, a resident himself: a person does not
 * arrive asking "which data type is this?" but "this is about my flat / my
 * health / my work / my free time / something went wrong / who is my team".
 * Each group answers one of those, and each carries «Wer hilft» — the people
 * on my team for this part of life (`config/who-helps.ts`).
 *
 *   living      — Zuhause: the flat, the people in it, running the household
 *   health      — Gesundheit & Recht: insurance, doctors, permit, legal contacts
 *   integration — Arbeit & Lernen: places to work or volunteer, learning, career
 *   community   — Freizeit & Leute: the agenda, the marketplace, a tandem
 *   concerns    — Anliegen: something is broken or wrong; where did it go
 *   team        — Mein Team: who accompanies me, and the conversation with them
 *   account     — me and this app (the header's account menu)
 *
 * THE RULE that still holds: a group is named for what it IS, never for what
 * you DO there. A verb heading breaks the day its verb is feature-flagged away
 * ("Zusammen entscheiden" once held nothing to decide).
 *
 * `portal-nav-groups.test.ts` holds the line: every group must survive every
 * brand's feature flags with at least two items, because a one-item accordion
 * is a link wearing a hat.
 */
export type PortalNavGroup =
  'living' | 'health' | 'integration' | 'community' | 'concerns' | 'team' | 'account'

export const PORTAL_NAV_GROUP_ORDER: readonly PortalNavGroup[] = [
  'living',
  'health',
  'integration',
  'community',
  'concerns',
  'team',
  'account',
]

export interface PortalNavItem {
  href: string
  /** Names the `nav.<labelKey>` message; resolved in the reader's language. */
  labelKey:
    | 'overview'
    | 'messages'
    | 'apartment'
    | 'expenses'
    | 'roommates'
    | 'chores'
    | 'housing'
    | 'report'
    | 'reports'
    | 'complaints'
    | 'preferences'
    | 'accountSecurity'
    | 'profile'
    | 'help'
    | 'transfer'
    | 'rules'
    | 'decisions'
    | 'learning'
    | 'opportunities'
    | 'marketplace'
    | 'agenda'
    | 'documents'
    | 'team'
    // S4 community
    | 'directory'
    | 'tandem'
    // S2 career
    | 'career'
  icon: keyof typeof NAV_ICONS
  /**
   * One line under the label, for two destinations that are easy to confuse:
   * "Etwas melden" (something in the flat) and "Beschwerde an AOZ" (about the
   * organisation or a decision). Key `navHint.<labelKey>`.
   */
  hint?: true
  /** Position in the phone's bottom bar (1–4, plus «Mehr»). */
  tab?: 1 | 2 | 3 | 4
  /** In the bottom bar, show the GROUP's name ("Zuhause") instead of the item's. */
  tabShowsGroup?: true
  /** One short word for the bottom bar, where the full label would be cut. */
  tabLabelKey?: 'tabWork' | 'tabReport'
  group: PortalNavGroup
  requiresFeature?: keyof BrandFeatures
  /**
   * Hidden for a client who already holds a place. `/portal/housing` is a
   * browser for finding one, and it redirects a placed client straight back
   * to the overview — a menu item that only bounces is a dead end. The page
   * keeps its own guard; this only keeps the menu honest.
   */
  onlyUnplaced?: boolean
}

/** What the portal nav needs to know about the reader. Absent = not placed. */
export interface PortalNavContext {
  placed?: boolean
}

/**
 * Counts shown beside nav items, keyed by the item's label key — unread
 * messages, proposals from the team waiting for an answer.
 */
export type PortalNavBadges = Partial<Record<PortalNavItem['labelKey'], number>>

export function navBadgeCount(item: PortalNavItem, badges: PortalNavBadges): number {
  return badges[item.labelKey] ?? 0
}

/**
 * Destinations that still exist as routes (old bookmarks, redirects) but must
 * not appear in any menu. Events and activities became ONE agenda
 * (2026-12-08); their old addresses redirect into it with the right facet.
 */
export const PORTAL_NAV_HIDDEN_ROUTES = ['/portal/events', '/portal/activities'] as const

/** Sidebar / Mehr sheet: every life area. Account lives in the header. */
export const PORTAL_SIDEBAR_GROUPS: readonly PortalNavGroup[] = [
  'living',
  'health',
  'integration',
  'community',
  'concerns',
  'team',
]

/**
 * Destinations the sidebar pins above the groups instead of filing inside one.
 *
 * "Übersicht" is where every group sends you back to; burying it as the first
 * child of "Zuhause" made the way home depend on which accordion happened to be
 * open. It keeps its `group` for the pillar directory and the tab bar — this
 * list only changes where the SIDEBAR draws it.
 */
export const PORTAL_SIDEBAR_PINNED: readonly string[] = ['/portal']

export const PORTAL_NAV_ITEMS: PortalNavItem[] = [
  // Zuhause — the flat, the people in it, and running the household.
  { href: '/portal', labelKey: 'overview', icon: 'home', tab: 1, group: 'living' },
  // The flat's own profile opens the group, and is the "Zuhause" tab.
  {
    href: '/portal/apartment',
    labelKey: 'apartment',
    icon: 'building',
    tab: 2,
    tabShowsGroup: true,
    group: 'living',
  },
  { href: '/portal/roommates', labelKey: 'roommates', icon: 'users', group: 'living' },
  { href: '/portal/chores', labelKey: 'chores', icon: 'calendar', group: 'living' },
  {
    href: '/portal/expenses',
    labelKey: 'expenses',
    icon: 'wallet',
    group: 'living',
    requiresFeature: 'householdMoney',
  },
  { href: '/portal/rules', labelKey: 'rules', icon: 'scroll', group: 'living' },
  {
    href: '/portal/housing',
    labelKey: 'housing',
    icon: 'house-plus',
    group: 'living',
    onlyUnplaced: true,
  },
  { href: '/portal/transfer', labelKey: 'transfer', icon: 'transfer', group: 'living' },
  // Gesundheit & Recht — facts that belong to the PERSON and follow them
  // between flats: insurance, doctors, permit, legal contacts; and the
  // addresses for them.
  { href: '/portal/unterlagen', labelKey: 'documents', icon: 'clipboard', group: 'health' },
  { href: '/portal/directory', labelKey: 'directory', icon: 'building', group: 'health' },
  // Arbeit & Lernen — where I am going next. Einsatzplätze is a tab: finding a
  // place to work or volunteer is the resident's main move toward integration.
  {
    href: '/portal/opportunities',
    labelKey: 'opportunities',
    icon: 'opportunities',
    tab: 3,
    tabLabelKey: 'tabWork',
    group: 'integration',
  },
  { href: '/portal/learning', labelKey: 'learning', icon: 'learning', group: 'integration' },
  { href: '/portal/profile/career', labelKey: 'career', icon: 'learning', group: 'integration' },
  // Freizeit & Leute — one agenda (house events + activities in the city),
  // the marketplace, a tandem. A noun, so losing `decisions` to a brand flag
  // leaves the heading true.
  { href: '/portal/agenda', labelKey: 'agenda', icon: 'event', group: 'community' },
  { href: '/portal/marketplace', labelKey: 'marketplace', icon: 'shop', group: 'community' },
  { href: '/portal/tandem', labelKey: 'tandem', icon: 'volunteer', group: 'community' },
  {
    href: '/portal/decisions',
    labelKey: 'decisions',
    icon: 'vote',
    group: 'community',
    requiresFeature: 'householdVotes',
  },
  // Anliegen — two doors that look alike and are not: "Etwas melden" is about
  // the flat or a housemate; "Beschwerde an AOZ" is about the organisation or
  // a decision. Each says so in its own line.
  {
    href: '/portal/report',
    labelKey: 'report',
    icon: 'alert',
    tab: 4,
    tabLabelKey: 'tabReport',
    hint: true,
    group: 'concerns',
  },
  { href: '/portal/reports', labelKey: 'reports', icon: 'clipboard', group: 'concerns' },
  {
    href: '/portal/complaints',
    labelKey: 'complaints',
    icon: 'scroll',
    hint: true,
    group: 'concerns',
  },
  // Mein Team — the people accompanying me, and the one conversation with them.
  { href: '/portal/team', labelKey: 'team', icon: 'users', group: 'team' },
  { href: '/portal/messages', labelKey: 'messages', icon: 'message', group: 'team' },
  // Mein Konto — me and this app.
  { href: '/portal/profile', labelKey: 'profile', icon: 'settings', group: 'account' },
  { href: '/portal/preferences', labelKey: 'preferences', icon: 'wrench', group: 'account' },
  // How I sign in: password, passkeys, a second factor (AccountKit's panel).
  { href: '/portal/konto', labelKey: 'accountSecurity', icon: 'settings', group: 'account' },
  { href: '/portal/help', labelKey: 'help', icon: 'help', group: 'account' },
]

export function visiblePortalNavItems(context: PortalNavContext = {}): PortalNavItem[] {
  return PORTAL_NAV_ITEMS.filter(
    (item) =>
      isAvailable(item.href) &&
      (!item.requiresFeature || BRAND.features[item.requiresFeature]) &&
      !(item.onlyUnplaced && context.placed),
  )
}

/**
 * The phone's bottom bar: Übersicht, Zuhause, Einsatzplätze, Melden — plus
 * «Mehr». The same for every brand since the life-area nav (2026-12-08).
 */
export function portalTabItems(context: PortalNavContext = {}): PortalNavItem[] {
  return visiblePortalNavItems(context)
    .filter((item) => item.tab !== undefined)
    .sort((a, b) => (a.tab ?? 0) - (b.tab ?? 0))
}

/** The bottom-bar destinations, in the order they are pinned. */
export const PORTAL_TAB_ITEMS: PortalNavItem[] = PORTAL_NAV_ITEMS.filter(
  (item) => item.tab !== undefined,
).sort((a, b) => (a.tab ?? 0) - (b.tab ?? 0))

export function portalSidebarItems(context: PortalNavContext = {}): PortalNavItem[] {
  return visiblePortalNavItems(context).filter((item) => PORTAL_SIDEBAR_GROUPS.includes(item.group))
}

export function portalAccountItems(context: PortalNavContext = {}): PortalNavItem[] {
  return visiblePortalNavItems(context).filter((item) => item.group === 'account')
}

/** The group a portal path belongs to — for «Wer hilft» on a page. */
export function portalGroupOf(pathname: string): PortalNavGroup | null {
  const match = PORTAL_NAV_ITEMS.filter(
    (item) =>
      item.href !== '/portal' && (pathname === item.href || pathname.startsWith(`${item.href}/`)),
  ).sort((a, b) => b.href.length - a.href.length)[0]
  return match?.group ?? null
}
