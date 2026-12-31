/**
 * Organization Contact & Enforcement — SSOT
 *
 * Who residents actually reach when something breaks, someone is in danger, or
 * a conflict needs a human — and what happens when rules are broken.
 *
 * The facts (numbers, address, hours) belong to the operator and live in
 * `operators/<id>.ts`; this file says what each is FOR. They name the
 * rule-issuing ORGANISATION (BRAND.orgName), not the product.
 */
import { BRAND } from './brand'
import type { GlyphName } from './glyphs'
import { REGION } from './regions'

export interface ContactChannel {
  /** Stable id — the portal translates label/sublabel by it (`lib/i18n/org-contact.ts`). */
  id: 'conflict' | 'repair' | 'email' | 'notice'
  icon: GlyphName
  /** What this channel is FOR — residents pick by situation, not by org chart. */
  label: string
  value: string
  sublabel?: string
  /** `tel:` or `mailto:` when the value can be tapped. */
  href?: string
}

/** Ordered by urgency of the situation, not by organizational hierarchy. */
export const ORG_CONTACT = {
  /** Life-and-limb emergencies — always first, never behind office hours. */
  emergency: {
    ...REGION.emergency,
    orgLabel: `${BRAND.orgName} Notfall-Nummer`,
    orgNumber: BRAND.contact.emergencyPhone,
    orgHours: 'Ausserhalb der Bürozeiten',
  },

  /** Named primitives — consumers that need ONE number reference these. */
  maintenancePhone: BRAND.contact.maintenancePhone,
  maintenanceEmail: BRAND.contact.maintenanceEmail,
  maintenanceHours: `Bürozeiten: ${BRAND.contact.officeHourWindows.join(' und ')} Uhr`,
  /** The two office-hour windows as data — the portal phrases them per language. */
  officeHourWindows: BRAND.contact.officeHourWindows,
}

/** The display list for the help page — derived, never restated. */
export const ORG_CONTACT_CHANNELS: readonly ContactChannel[] = [
  {
    id: 'conflict',
    icon: 'message',
    label: 'Konfliktsituationen (Unstimmigkeiten, Ruhestörung)',
    value: 'Fachbereich Wohnen',
    sublabel: `Telefonisch über die ${BRAND.careTeam} — oder direkt hier im Portal melden`,
  },
  {
    id: 'repair',
    icon: 'wrench',
    label: 'Schadenfall und Reparaturbedarf',
    value: ORG_CONTACT.maintenancePhone,
    href: `tel:${ORG_CONTACT.maintenancePhone.replace(/\s/g, '')}`,
    sublabel: ORG_CONTACT.maintenanceHours,
  },
  {
    id: 'email',
    icon: 'mail',
    label: 'Bewirtschaftung per E-Mail',
    value: ORG_CONTACT.maintenanceEmail,
    href: `mailto:${ORG_CONTACT.maintenanceEmail}`,
    sublabel: 'Schäden und Reparaturen während der Bürozeiten',
  },
  {
    id: 'notice',
    icon: 'pin',
    label: 'Aushang in der Wohnliegenschaft',
    value: 'Alle Kontaktdaten',
    sublabel: 'Jederzeit am Aushang in Ihrem Haus zu finden',
  },
]

/**
 * What happens when rules are broken — shown WITH the rule book, because a
 * consequence nobody was told about is not a consequence, it is a surprise.
 * Wording follows the signed Hausordnung.
 */
export const ORG_ENFORCEMENT = {
  title: 'Sanktionen und Konsequenzen',
  paragraphs: [
    'Verstösse gegen die schweizerische Rechtsordnung (Drohung, Gewalt, Drogenbesitz usw.) werden der Polizei gemeldet.',
    `Verstösse gegen die Hausordnung führen zu einer Verwarnung. Im Wiederholungsfall sowie in schwerwiegenden Fällen kann die ${BRAND.orgName} eine fristlose Kündigung der Unterkunft mit Hausverbot aussprechen.`,
    'Verrechnet werden: Ersatzschlüssel und Türschlösser bei Schlüsselverlust, mutwillige oder durch unsachgemässen Gebrauch verursachte Beschädigungen sowie Folgeschäden aus nicht gemeldeten Mängeln.',
  ],
} as const
