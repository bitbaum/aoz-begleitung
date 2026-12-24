/**
 * App-level labels: branding, page titles, form/action labels, empty states
 */
import { BRAND } from '@/lib/config/brand'

export const APP_LABELS = {
  name: BRAND.productName,
  tagline: BRAND.tagline,
  metaTitle: `${BRAND.productName} - ${BRAND.tagline}`,
  metaDescription: BRAND.metaDescription,
  algorithm: 'Algorithmus',
  help: 'Hilfe',
} as const

/**
 * Page titles / page-level action labels.
 *
 * Deliberately NOT typed as `Record<string, string>`: that type makes every
 * key lookup type-check, so a typo or a missing entry silently renders
 * `undefined` (an empty button/link with no accessible name). `as const`
 * makes the compiler reject unknown keys instead.
 */
export const PAGE_TITLES = {
  residents: BRAND.clientTermPlural,
  housing: 'Unterkünfte',
  newHousing: 'Neue Unterkunft',
  incidents: 'Vorfälle',
  matching: 'Matching',
  placements: 'Platzierungen',
  analytics: 'Auswertung',
  chores: 'Haushaltsaufgaben',
  transferRequests: 'Verlegungsanfragen',
} as const

export const EMPTY_STATE_LABELS = {
  noResidents: `Keine ${BRAND.clientTermPlural} erfasst`,
  noHousing: 'Keine Unterkünfte erfasst',
  noIncidents: 'Keine Vorfälle dokumentiert',
  noMatches: 'Keine passenden Ergebnisse',
  // Matching page
  noResidentsAtAll: `Keine ${BRAND.clientTermPlural} vorhanden`,
  allResidentsPlaced: `Alle ${BRAND.clientTermPlural} sind platziert`,
  noAvailableUnits: 'Keine verfügbaren Unterkünfte',
  noHousingArchived: 'Keine archivierten Unterkünfte',
  createResident: `Neue*n ${BRAND.clientTerm} erfassen`,
  createHousing: 'Neue Unterkunft erfassen',
  createHousingFirst: 'Erste Unterkunft erstellen',
  algorithmLink: 'Wie funktioniert der Algorithmus?',
}

export const FORM_LABELS: Record<string, string> = {
  save: 'Speichern',
  cancel: 'Abbrechen',
  create: 'Erstellen',
  edit: 'Bearbeiten',
  delete: 'Löschen',
  search: 'Suchen',
  filter: 'Filtern',
  all: 'Alle',
  back: 'Zurück',
  next: 'Weiter',
  submit: 'Absenden',
  reset: 'Zurücksetzen',
  close: 'Schliessen',
  confirm: 'Bestätigen',
  add: 'Hinzufügen',
  remove: 'Entfernen',
  select: 'Auswählen',
  upload: 'Hochladen',
  download: 'Herunterladen',
  export: 'Exportieren',
  import: 'Importieren',
}

export const ACTION_LABELS: Record<string, string> = {
  newHousing: 'Neue Unterkunft',
  newIncident: 'Neuer Vorfall',
  newPlacement: 'Neue Platzierung',
  placeResident: `${BRAND.clientTerm} platzieren`,
}
