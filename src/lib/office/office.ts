import { defineBackOffice, type LabelOverrides } from '@bitbaum/adminkit'
import { BRAND } from '@/lib/config/brand'
import { STAFF_ROLE_COUNT } from './facts'

/**
 * The back office: its screens in order, and the words that differ from
 * adminkit's catalogue (which says «du»; staff here are addressed as «Sie»).
 *
 * adminkit's «Geld» screen is left out: the product takes no payments, and an
 * empty screen about money would only raise a question.
 */
export const OFFICE_BASE = '/manage'

/** adminkit asks for each of its languages; the build has already swapped the text. */
const inStaffLanguage = (text: string) => ({ de: text, en: text })

const defined = defineBackOffice({
  product: BRAND.productName,
  screens: [
    {
      id: 'numbers',
      title: inStaffLanguage('Nutzung'),
      lead: inStaffLanguage('Wer das Portal benutzt und wofür.'),
    },
    {
      id: 'impact',
      title: inStaffLanguage('Wirkung'),
      lead: inStaffLanguage('Ob sich etwas verbessert, gemessen an den Werten vor dem Start.'),
    },
    {
      id: 'growth',
      title: inStaffLanguage('Kundschaft'),
      lead: inStaffLanguage('Wen Sie heute anschreiben, und was daraus geworden ist.'),
    },
    {
      id: 'presentations',
      title: inStaffLanguage('Präsentationen'),
      lead: inStaffLanguage('Für jede Zielgruppe eine. Sie verschicken einen persönlichen Link.'),
    },
    {
      id: 'product',
      title: inStaffLanguage('Produkt'),
      lead: inStaffLanguage('Name, Farben und Module dieser Installation.'),
    },
    {
      id: 'records',
      title: inStaffLanguage('Protokoll & Daten'),
      lead: inStaffLanguage('Wer was geändert hat, und wie Daten herauskommen.'),
    },
  ],
})

const ORDER = [
  'overview',
  'inbox',
  'people',
  'numbers',
  'impact',
  'growth',
  'presentations',
  'product',
  'records',
  'health',
]

/** A screen whose reason to exist is switched off by this operator is not there. */
const isOn = (id: string) => id !== 'impact' || BRAND.features.pilotMeasurement

export const OFFICE = {
  ...defined,
  screens: ORDER.filter(isOn).flatMap((id) => defined.screens.filter((s) => s.id === id)),
}

/** Screens of whoever sells the product. The customer's own administrators never see them. */
const SELLER_SCREENS: readonly string[] = ['growth']

export function officeFor(seller: boolean) {
  return seller
    ? OFFICE
    : { ...OFFICE, screens: OFFICE.screens.filter((s) => !SELLER_SCREENS.includes(s.id)) }
}

export const OFFICE_LABELS: LabelOverrides = {
  eyebrow: 'Verwaltung',
  screens: { overview: 'Übersicht', inbox: 'Anfragen', people: 'Team', health: 'Technik' },
  leads: {
    overview: 'Was auf Sie wartet, und wie es läuft.',
    inbox: 'Fragen und Beschwerden, die an die Leitung gehen.',
    people: `Wer hier arbeitet und was die Person darf. Es gibt ${STAFF_ROLE_COUNT} Rollen.`,
    health: 'Ob alles funktioniert.',
  },
  overview: {
    prepared: 'Zu tun',
    nothing: 'Nichts wartet auf Sie.',
    sevenDays: 'Letzte 7 Tage',
  },
  inbox: {
    none: 'Noch keine Anfrage.',
    yourReply: 'Ihre Antwort',
    sendFailed:
      'Die Antwort konnte nicht gesendet werden. Unter «Technik» sehen Sie, ob E-Mail funktioniert.',
  },
}
