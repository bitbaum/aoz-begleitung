import { ALL_MODULES } from '../modules'
import type { Operator } from './types'

/**
 * A second organisation for refugees, invented: another name, another canton,
 * a team divided differently, and working in French. One person does casework
 * and work integration; the team in the houses also runs volunteering.
 *
 * It is not a demo but a proof: CI sets it up on an empty database and walks
 * the first day through it, exactly as for AOZ. What fails here would fail for
 * the next real organisation. Its numbers are zeros on purpose.
 */
export const beispiel: Operator = {
  id: 'beispiel',
  shortName: 'Exemple',
  orgName: 'Association Exemple',
  productName: 'Association Exemple',
  tagline: 'Arriver et avancer',
  metaDescription:
    'Logement, quotidien et travail au même endroit, pour les personnes qui arrivent',
  landing: 'placement',
  portalName: 'Mon espace',
  portalTitleKey: 'portal.title',
  clientTerm: 'participant·e',
  clientTermPlural: 'participant·es',
  staffLanguage: 'fr',
  careTeam: 'Accompagnement',
  abroad: {
    en: { clients: 'participants', tagline: 'Arriving and moving on' },
    fr: { clients: 'participant·es', tagline: 'Arriver et avancer' },
  },
  codePrefix: 'AE-',
  residentCodePrefix: 'PA-',
  colors: { mark: '#2454A0', action: '#1E4078', canvas: '#F3F5F9' },
  contact: {
    emergencyPhone: '000 000 00 10',
    maintenancePhone: '000 000 00 11',
    maintenanceEmail: 'reparations@exemple.example',
    officeHourWindows: ['08:30–11:30', '13:30–16:30'],
  },
  modules: ALL_MODULES,
  desks: {
    SOZIALARBEIT: { work: 'Suivi social', title: 'Suivi social' },
    JOBCOACH: { work: 'Insertion professionnelle', coveredBy: 'SOZIALARBEIT' },
    FREIWILLIGENARBEIT: { work: 'Bénévolat', coveredBy: 'BETREUUNG' },
    LIEGENSCHAFTEN: { work: 'Intendance', title: 'Intendance' },
  },
  region: 'schweiz',
  programmes: ['POTENZIALABKLAERUNG', 'GASTROKURS', 'PFLEGEKURS_SRK', 'REINIGUNGSKURS', 'OTHER'],
  features: {
    householdMoney: false,
    householdVotes: false,
    householdPrimaryNav: false,
    matchingFastDefault: true,
    pilotMeasurement: false,
    marketplaceSales: true,
    productStory: false,
    privateFront: false,
    workPages: false,
  },
}
