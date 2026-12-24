import { ALL_MODULES } from '../modules'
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
  modules: ALL_MODULES,
  features: {
    householdMoney: false,
    householdVotes: false,
    householdPrimaryNav: false,
    matchingFastDefault: true,
    // See the field docs: a public identity-minting door into a database of
    // asylum seekers' records is not a feature this brand may have.
    selfServeHousehold: false,
    // The AOZ pilot is judged on these numbers. @see CLAUDE.md "Measuring Success"
    pilotMeasurement: true,
    // Owner decision 2026-12-08: selling one's own belongings is a private sale.
    marketplaceSales: true,
    productStory: true,
    privateFront: true,
  },
}
