import { ALL_MODULES } from '../modules'
import { ALL_PROGRAMMES } from '../programme-ids'
import type { Operator } from './types'

/**
 * AOZ, the organisation this product was built for, and the default.
 *
 * Contacts: the official «Hausordnung» (signed paper document, Stand Januar
 * 2026), page 2. They are the REAL numbers: a resident in trouble will dial
 * them, so a plausible invention would be worse than none.
 */
export const aoz: Operator = {
  id: 'aoz',
  shortName: 'AOZ',
  orgName: 'AOZ',
  productName: 'AOZ',
  tagline: 'Integrationsplattform',
  metaDescription:
    'Wohnstabilität sichern, Integrationsfortschritte sichtbar machen und Fachpersonen in einem gemeinsamen Verlauf koordinieren',
  landing: 'placement',
  portalName: 'Mein Bereich',
  portalTitleKey: 'portal.title',
  clientTerm: 'Klient*in',
  clientTermPlural: 'Klient*innen',
  staffLanguage: 'de',
  careTeam: 'Betreuung',
  abroad: {
    en: { clients: 'clients', tagline: 'Integration platform' },
    fr: { clients: 'personnes accompagnées', tagline: 'Plateforme d’intégration' },
  },
  codePrefix: 'AOZ-',
  residentCodePrefix: 'KL-',
  colors: { mark: '#E63946', action: '#195252', canvas: '#F2F5F4' },
  contact: {
    emergencyPhone: '044 415 63 30',
    maintenancePhone: '044 415 67 31',
    maintenanceEmail: 'bewirtschaftung@aoz.ch',
    officeHourWindows: ['09:00–11:00', '14:00–16:00'],
  },
  // The signed «Hausordnung», Stand Januar 2026: its own wording where it names
  // this city's waste system and when a place is given to somebody else.
  houseRules: {
    reachability: {
      body: 'Bewohnende sind für die AOZ grundsätzlich erreichbar. Eine längere Abwesenheit wird der Sozialberatung vorher gemeldet. Wer während zwei Monaten weder telefonisch noch schriftlich erreichbar ist, verliert den Platz — die Unterkunft wird für andere Bewohnende freigegeben. Wichtige Dokumente, persönliche Effekten mit emotionalem Wert und Wertsachen werden in diesem Fall 12 Monate aufbewahrt; alles andere wird kostenpflichtig entsorgt.',
    },
    waste_recycling: {
      body: 'Hausabfall gehört in die dafür bestimmten Abfallsäcke (blaue «Züri-Säcke») und danach in die vorgesehenen Container. Plastik, Glas, Metall, Öl, Elektrogeräte und Sperrgut werden selbstständig an den offiziellen Sammelstellen von ERZ (Entsorgung + Recycling Zürich) entsorgt.',
    },
  },
  modules: ALL_MODULES,
  desks: {
    SOZIALARBEIT: { work: 'Sozialarbeit', title: 'Sozialarbeit' },
    JOBCOACH: { work: 'Jobcoaching', title: 'Jobcoach' },
    FREIWILLIGENARBEIT: { work: 'Freiwilligenarbeit', title: 'Freiwilligenarbeit' },
    LIEGENSCHAFTEN: { work: 'Liegenschaften', title: 'Liegenschaften' },
  },
  region: 'zuerich',
  programmes: ALL_PROGRAMMES,
  programmePage: 'https://www.aoz.ch/gep',
  features: {
    householdMoney: false,
    householdVotes: false,
    householdPrimaryNav: false,
    matchingFastDefault: true,
    // The AOZ pilot is judged on these numbers. @see CLAUDE.md "Measuring Success"
    pilotMeasurement: true,
    // Owner decision 2026-12-08: selling one's own belongings is a private sale.
    marketplaceSales: true,
    productStory: true,
    privateFront: true,
    workPages: true,
  },
}
