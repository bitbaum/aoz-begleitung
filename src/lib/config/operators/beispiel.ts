import { ALL_MODULES } from '../modules'
import type { Operator } from './types'

/**
 * A second organisation for refugees, invented: another name, another canton,
 * and a team divided differently. One person does casework and work
 * integration; the team in the houses also runs volunteering.
 *
 * It is not a demo but a proof: CI sets it up on an empty database and walks
 * the first day through it, exactly as for AOZ. What fails here would fail for
 * the next real organisation. Its numbers are zeros on purpose.
 */
export const beispiel: Operator = {
  id: 'beispiel',
  shortName: 'Beispiel',
  orgName: 'Verein Beispiel',
  productName: 'Verein Beispiel',
  tagline: 'Ankommen und vorankommen',
  metaDescription: 'Wohnen, Alltag und Arbeit an einem Ort: für Menschen, die neu hier sind',
  landing: 'placement',
  portalName: 'Mein Bereich',
  portalTitleKey: 'portal.title',
  clientTerm: 'Teilnehmer*in',
  clientTermPlural: 'Teilnehmer*innen',
  careTeam: 'Hausbegleitung',
  abroad: {
    en: { clients: 'participants', tagline: 'Arriving and moving on' },
    fr: { clients: 'participant·es', tagline: 'Arriver et avancer' },
  },
  codePrefix: 'VB-',
  residentCodePrefix: 'TN-',
  colors: { mark: '#2454A0', action: '#1E4078', canvas: '#F3F5F9' },
  contact: {
    emergencyPhone: '000 000 00 10',
    maintenancePhone: '000 000 00 11',
    maintenanceEmail: 'reparaturen@beispiel.example',
    officeHourWindows: ['08:30–11:30', '13:30–16:30'],
  },
  modules: ALL_MODULES,
  desks: {
    SOZIALARBEIT: { work: 'Fallführung', title: 'Fallführung' },
    JOBCOACH: { work: 'Arbeitsintegration', coveredBy: 'SOZIALARBEIT' },
    FREIWILLIGENARBEIT: { work: 'Freiwilligenarbeit', coveredBy: 'BETREUUNG' },
    LIEGENSCHAFTEN: { work: 'Hausdienst', title: 'Hausdienst' },
  },
  region: 'schweiz',
  programmes: ['POTENZIALABKLAERUNG', 'GASTROKURS', 'PFLEGEKURS_SRK', 'REINIGUNGSKURS', 'OTHER'],
  programmePage: null,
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
