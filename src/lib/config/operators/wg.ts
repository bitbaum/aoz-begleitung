import { ALL_MODULES } from '../modules'
import { aoz } from './aoz'
import type { Operator } from './types'

/**
 * A real shared flat (first: the pilot flat). Same product, different
 * register: nobody in a WG is "placed" by a "system".
 */
export const wg: Operator = {
  id: 'wg',
  shortName: 'WG',
  // The product is WG; the organisation behind the rules is AOZ, and so are
  // its contacts.
  orgName: aoz.orgName,
  contact: aoz.contact,
  productName: 'WG Zuhause',
  tagline: 'Gemeinsam wohnen',
  metaDescription:
    'Gemeinsam wohnen, fair geteilt: Ausgaben, Aufgaben und Absprachen für die ganze Wohnung',
  landing: 'household',
  portalName: 'Mein Zuhause',
  portalTitleKey: 'portal.titleHousehold',
  clientTerm: 'Mitbewohner*in',
  clientTermPlural: 'Mitbewohner*innen',
  careTeam: 'Betreuung',
  abroad: {
    en: { clients: 'flatmates', tagline: 'Living together' },
    fr: { clients: 'colocataires', tagline: 'Vivre ensemble' },
  },
  codePrefix: 'WG-',
  residentCodePrefix: 'MB-',
  colors: aoz.colors,
  modules: ALL_MODULES,
  features: {
    householdMoney: true,
    householdVotes: true,
    householdPrimaryNav: true,
    matchingFastDefault: false,
    // A WG deployment IS one flat, and the person signing up lives in it. This
    // is what makes the product usable without an administrator to issue codes.
    selfServeHousehold: true,
    // There is no pilot in a real WG, and no baseline month to compare against.
    pilotMeasurement: false,
    marketplaceSales: true,
    productStory: true,
    privateFront: false,
  },
}
