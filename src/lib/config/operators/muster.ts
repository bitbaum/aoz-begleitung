import { ALL_MODULES } from '../modules'
import type { Operator } from './types'

/**
 * A buyer who does not exist: a foundation that runs student houses.
 *
 * It proves the promise of this folder (another name, other words, another
 * colour, fewer modules, no code changed) and is what a prospective operator
 * is shown. `operator-preset.test.ts` builds on it. The numbers are zeros on
 * purpose: nobody may be able to dial them.
 */
export const muster: Operator = {
  id: 'muster',
  shortName: 'Muster',
  orgName: 'Stiftung Muster',
  productName: 'Muster Wohnen',
  tagline: 'Studentisches Wohnen',
  metaDescription:
    'Zimmer, Zusammenleben und Anliegen an einem Ort: für die Häuser der Stiftung Muster',
  landing: 'placement',
  portalName: 'Mein Bereich',
  portalTitleKey: 'portal.title',
  clientTerm: 'Bewohner*in',
  clientTermPlural: 'Bewohner*innen',
  staffLanguage: 'de',
  careTeam: 'Hausleitung',
  abroad: {
    en: { clients: 'residents', tagline: 'Student housing' },
    fr: { clients: 'résident·es', tagline: 'Logement étudiant' },
  },
  codePrefix: 'MU-',
  residentCodePrefix: 'BW-',
  colors: { mark: '#5B3FA8', action: '#3B2F80', canvas: '#F4F3F8' },
  contact: {
    emergencyPhone: '000 000 00 00',
    maintenancePhone: '000 000 00 01',
    maintenanceEmail: 'reparaturen@muster.example',
    officeHourWindows: ['09:00–11:00', '14:00–16:00'],
  },
  modules: {
    ...ALL_MODULES,
    integration: false,
    personalFacts: false,
    tandem: false,
    directory: false,
  },
  // A house has a manager and somebody for the buildings; nobody else.
  desks: {
    SOZIALARBEIT: { work: 'Beratung', coveredBy: 'BETREUUNG' },
    JOBCOACH: { work: 'Arbeit', coveredBy: 'BETREUUNG' },
    FREIWILLIGENARBEIT: { work: 'Gemeinschaft', coveredBy: 'BETREUUNG' },
    LIEGENSCHAFTEN: { work: 'Technik', title: 'Hauswartung' },
  },
  region: 'schweiz',
  programmes: ['OTHER'],
  features: {
    householdMoney: true,
    householdVotes: true,
    householdPrimaryNav: false,
    matchingFastDefault: true,
    pilotMeasurement: false,
    marketplaceSales: true,
    productStory: false,
    privateFront: false,
    workPages: false,
  },
}
