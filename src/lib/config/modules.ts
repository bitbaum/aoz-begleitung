/**
 * Modules: the parts of the product an operator can leave out.
 *
 * One list says what belongs to a module: the staff permissions it is guarded
 * by and the addresses it answers. Switching one off (`operators/<id>.ts`)
 * therefore removes it everywhere at once: `hasPermission` says no for
 * everybody, the menus skip it and the proxy answers 404. A page never asks
 * "is this operator AOZ?".
 *
 * What is not in this list (people, housing, matching and placements,
 * repairs, messages, incidents, rules, the agenda) is the product itself.
 */

export type ModuleId =
  | 'integration'
  | 'events'
  | 'marketplace'
  | 'tandem'
  | 'directory'
  | 'personalFacts'
  | 'surveys'
  | 'inspections'
  | 'complaints'
  | 'aiAssistant'

export interface ModuleSpec {
  id: ModuleId
  label: string
  /** One line for the owner who decides about it. */
  description: string
  /** Staff permissions of this module, by prefix (`marketplace:`). */
  permissions: readonly string[]
  /** Staff, client and public addresses, each with everything below it. */
  paths: readonly string[]
}

export const MODULES: readonly ModuleSpec[] = [
  {
    id: 'integration',
    label: 'Arbeit & Lernen',
    description: 'Einsatzplätze, Aktivitäten in der Stadt, Kurse, Lebenslauf und Bewerbungen.',
    permissions: ['opportunities:', 'activities:', 'learning:', 'career:', 'documents:'],
    paths: [
      '/opportunities',
      '/activities',
      '/learning',
      '/partner',
      '/api/partner',
      '/portal/opportunities',
      '/portal/activities',
      '/portal/learning',
      '/portal/profile/career',
      '/portal/arbeit',
    ],
  },
  {
    id: 'events',
    label: 'Veranstaltungen',
    description: 'Hausversammlungen und gemeinsame Termine.',
    permissions: ['events:'],
    paths: ['/events', '/portal/events'],
  },
  {
    id: 'marketplace',
    label: 'Marktplatz',
    description: 'Sachen und Hilfe weitergeben, von Haus zu Haus.',
    permissions: ['marketplace:'],
    paths: ['/marketplace', '/portal/marketplace', '/api/portal/marketplace'],
  },
  {
    id: 'tandem',
    label: 'Tandems',
    description: 'Freiwillige begleiten eine Person. Mit eigener öffentlicher Anmeldung.',
    permissions: ['tandem:'],
    paths: [
      '/tandems',
      '/freiwillig',
      '/portal/tandem',
      '/mitmachen',
      '/en/mitmachen',
      '/fr/mitmachen',
    ],
  },
  {
    id: 'directory',
    label: 'Adressverzeichnis',
    description: 'Ämter, Praxen und Beratungsstellen mit Sprachen.',
    permissions: ['directory:'],
    paths: ['/directory', '/portal/directory'],
  },
  {
    id: 'personalFacts',
    label: 'Unterlagen',
    description:
      'Versicherung, Ärzt*innen, Bewilligung und Fristen, von der Person selbst erfasst.',
    permissions: ['clientFacts:'],
    paths: ['/approvals', '/portal/unterlagen'],
  },
  {
    id: 'surveys',
    label: 'Umfragen',
    description: 'Anonyme Umfragen. Es wird nie gespeichert, wer was geantwortet hat.',
    permissions: ['surveys:'],
    paths: ['/surveys', '/portal/surveys'],
  },
  {
    id: 'inspections',
    label: 'Inspektionen',
    description: 'Abnahmen und periodische Kontrollen, auch durch externe Personen.',
    permissions: ['inspections:'],
    paths: ['/inspections'],
  },
  {
    id: 'complaints',
    label: 'Beschwerden',
    description: 'Beschwerden über die Organisation, getrennt vom Team, das sie betreffen.',
    permissions: ['complaints:'],
    paths: ['/complaints', '/portal/complaints', '/api/portal/complaints'],
  },
  {
    id: 'aiAssistant',
    label: 'KI-Assistent',
    description: 'Hilft beim Schreiben und beantwortet Fragen zum Produkt.',
    permissions: ['ai:'],
    paths: ['/ai-assistant', '/api/ai'],
  },
]

export const ALL_MODULES: Record<ModuleId, boolean> = Object.fromEntries(
  MODULES.map((module) => [module.id, true]),
) as Record<ModuleId, boolean>

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`)

/** The module an address belongs to, or null when it is part of the core. */
export function moduleOfPath(href: string): ModuleSpec | null {
  const path = href.split(/[?#]/)[0]
  return MODULES.find((module) => module.paths.some((base) => under(path, base))) ?? null
}

export function isPathOn(href: string, modules: Record<ModuleId, boolean>): boolean {
  const owner = moduleOfPath(href)
  return owner === null || modules[owner.id]
}

export function isPermissionOn(permission: string, modules: Record<ModuleId, boolean>): boolean {
  const owner = MODULES.find((module) =>
    module.permissions.some((prefix) => permission.startsWith(prefix)),
  )
  return owner === undefined || modules[owner.id]
}
