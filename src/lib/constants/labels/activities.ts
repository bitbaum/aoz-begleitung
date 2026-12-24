/**
 * Activities admin labels (German)
 */

import { BRAND } from '@/lib/config/brand'

export const ACTIVITIES_ADMIN_LABELS = {
  pageTitle: 'Aktivitäten',
  pageDescription: `Kurse, Treffen und Angebote, die ${BRAND.clientTermPlural} im Portal sehen.`,
  newAction: '+ Aktivität',
  statTotal: 'Gesamt',
  statLive: 'Veröffentlicht',
  statDrafts: 'Entwürfe',
  statHighlighted: 'Hervorgehoben',
  all: 'Alle',
  emptyTitle: 'Keine Aktivitäten vorhanden.',
  emptyAction: 'Erste Aktivität erstellen',
  portalBadge: 'Portal',
  edit: 'Bearbeiten',
  createTitle: 'Aktivität erstellen',
  createDescription: 'Neue Angebote bleiben als Entwurf verborgen, bis sie veröffentlicht werden.',
  editTitle: 'Aktivität bearbeiten',
  save: 'Speichern',
  cancel: 'Abbrechen',
  publish: 'Veröffentlichen',
  archive: 'Archivieren',
  backLabel: 'Zurück',
} as const
