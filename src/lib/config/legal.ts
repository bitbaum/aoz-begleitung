import { BRAND } from '@/lib/config/brand'
import { VENDOR } from '@/lib/config/vendor'
import { AI_DISCLOSURE_HREF, AI_PROVIDERS_TODAY } from '@/lib/config/ai-disclosure'

/**
 * Who runs this site and what it does with personal data — the one place the
 * Impressum and the Datenschutzerklärung read from.
 *
 * Every sentence here is a fact about THIS deployment that someone opened and
 * checked: the operator and contact, the hosting country, the mail transport,
 * the cookies the code sets. Nothing is boilerplate from a generator, because
 * a privacy statement that promises what the code does not do is worse than
 * none. There is deliberately no company name and no postal address: none
 * exists to print, and inventing one is the failure this file is here to avoid.
 *
 * AI is NOT restated here. `/ki-datenschutz` owns that, rendered from
 * `ai-disclosure.ts`; this page names the providers from the same list and
 * links there, so the two cannot disagree.
 */

export const IMPRESSUM_HREF = '/impressum'
export const PRIVACY_HREF = '/datenschutz'

/** The operator, as publicly named. */
export const OPERATOR = { name: VENDOR.name, site: VENDOR.site, email: VENDOR.email } as const

export const SOURCE_REPO_URL = VENDOR.sourceRepo

/** Who else handles data for this site. AI providers come from ai-disclosure. */
export const PROCESSORS = [
  {
    name: 'Hetzner',
    country: 'Deutschland',
    role: 'Server und Datenbank: Hier liegen alle Daten des Produkts.',
  },
  {
    name: 'Resend',
    country: 'USA',
    role: 'Versand von E-Mails wie Einladungen, Passwort-Rücksetzung und Benachrichtigungen. Übermittelt werden Empfängeradresse und Inhalt der jeweiligen E-Mail.',
  },
  ...AI_PROVIDERS_TODAY.map((provider) => ({
    name: provider.name,
    country: provider.country,
    role: 'KI-Hilfen für Fachpersonen, über einen kostenlosen Zugang ohne Auftragsbearbeitungsvertrag. Übermittelt werden echte Angaben; was genau, steht auf der Seite «KI und Datenschutz».',
  })),
  {
    name: 'Google, GitHub',
    country: 'USA',
    role: 'Nur wenn Sie die Anmeldung über diesen Dienst wählen: Er bestätigt dem Produkt Ihre Identität und übermittelt Name und E-Mail-Adresse Ihres Kontos dort.',
  },
] as const

export interface LegalSection {
  id: string
  title: string
  paragraphs: readonly string[]
}

export const LEGAL_LAST_UPDATED = '12. November 2026'

export const IMPRESSUM_COPY = {
  eyebrow: 'Rechtliches',
  title: 'Impressum',
  lead: 'Wer diese Website betreibt und wie Sie diese Person erreichen.',
  sections: [
    {
      id: 'betreiber',
      title: 'Betreiber und Kontakt',
      paragraphs: [
        `Diese Website und die Software dahinter werden von ${OPERATOR.name} (${OPERATOR.site}) entwickelt und betrieben.`,
        `Kontakt für alle Anliegen, auch zum Datenschutz: ${OPERATOR.email}`,
      ],
    },
    {
      id: 'organisation',
      title: `Verhältnis zur ${BRAND.orgName}`,
      paragraphs: [
        `Die Software ist für die Begleitarbeit der ${BRAND.orgName} gebaut und trägt deshalb deren Namen. Betrieben wird diese Website vom oben genannten Betreiber, nicht von der ${BRAND.orgName}; sie ist kein offizieller Auftritt der ${BRAND.orgName}.`,
      ],
    },
    {
      id: 'quellcode',
      title: 'Quellcode',
      paragraphs: [
        `Der Quellcode ist öffentlich und steht unter der MIT-Lizenz: ${SOURCE_REPO_URL}`,
      ],
    },
  ],
} as const satisfies LegalCopy

export const PRIVACY_COPY = {
  eyebrow: 'Rechtliches',
  title: 'Datenschutzerklärung',
  lead: 'Welche Personendaten diese Website bearbeitet, wozu, wo sie liegen und an wen Sie sich wenden können.',
  sections: [
    {
      id: 'verantwortlich',
      title: 'Verantwortlich',
      paragraphs: [
        `Verantwortlich für die Datenbearbeitung auf dieser Website ist der Betreiber: ${OPERATOR.name} (${OPERATOR.site}), ${OPERATOR.email}. Es gilt das Schweizer Datenschutzgesetz (DSG).`,
      ],
    },
    {
      id: 'oeffentlich',
      title: 'Öffentliche Seiten',
      paragraphs: [
        `Die öffentlichen Seiten (${BRAND.features.productStory ? 'Startseite, Blog, Roadmap, Changelog' : 'Startseite'} und die rechtlichen Seiten) sind ohne Konto lesbar. Sie setzen keine Cookies und binden keine Analyse- oder Werbedienste ein. Schriften werden vom eigenen Server geladen, nicht von einem Drittanbieter.`,
        'Beim Aufruf einer Seite erhält der Server technisch bedingt Ihre IP-Adresse, den Zeitpunkt und die aufgerufene Adresse, um die Seite auszuliefern.',
        'Ihre Wahl zwischen heller und dunkler Darstellung wird nur in Ihrem Browser gespeichert.',
      ],
    },
    ...(VENDOR.feedback
      ? [
          {
            id: 'rueckmeldung',
            title: 'Rückmeldungen',
            paragraphs: [
              `Auf den öffentlichen Seiten wird ein Rückmelde-Fenster von ${VENDOR.feedback.host} geladen, einem Dienst desselben Betreibers. Dabei erhält auch dieser Dienst Ihre IP-Adresse. Was Sie dort eingeben und absenden, geht an den Betreiber und dient dazu, Fehler zu beheben. Im angemeldeten Bereich wird dieses Fenster nicht geladen.`,
              'Das Fenster kann eine Sprachnachricht aufnehmen, aber erst wenn Sie das Mikrofon antippen und Ihr Browser die Freigabe erhält. Die Aufnahme wird von einem externen KI-Dienst in Text umgeschrieben. Das Fenster bietet ausserdem einen Chat, dessen Antworten eine KI schreibt; was Sie dort schreiben, und ein Auszug der angezeigten Seite gehen dafür an diesen Dienst.',
            ],
          },
        ]
      : []),
    {
      id: 'konto',
      title: 'Angemeldeter Bereich',
      paragraphs: [
        'Ein Konto können Sie mit E-Mail und Passwort, mit einem Anmeldelink per E-Mail, mit einem Passkey, mit einer Lightning-Wallet oder über Google, GitHub oder OrangeCat anlegen. Zugang zu Angaben über Personen erhält ein Konto erst, wenn es über einen persönlichen Einladungslink mit einer Fachperson oder einer Klientin bzw. einem Klienten verbunden ist.',
        `Bearbeitet werden die Angaben zum Konto (E-Mail-Adresse oder Code, bei Anmeldung über Google, GitHub oder OrangeCat auch der dort hinterlegte Name; das Passwort nur als nicht umkehrbarer Hashwert) und die Angaben, die Fachpersonen und ${BRAND.clientTermPlural} für die Begleitung erfassen: zum Wohnen, zum Alltag im Haus, zu Lernen und Arbeit sowie Nachrichten und Meldungen.`,
        `Dazu gehören auch besonders schützenswerte Angaben, soweit sie für Wohnen und Begleitung gebraucht werden: Unterstützungsbedarf und gesundheitsbezogene Angaben wie medizinische Geräte, Schlafgeräte, Mobilität oder eine ärztliche Bestätigung für ein Einzelzimmer; Kontakte zu Fachpersonen der Gesundheit; die Krankenversicherung; sowie Art und Ablaufdatum des Aufenthaltsausweises, wenn ${BRAND.clientTermPlural} sie selbst eintragen.`,
        'Nicht erfasst werden medizinische Diagnosen, Religion, politische Überzeugung und Einzelheiten des Asylverfahrens.',
        'Im angemeldeten Bereich werden ausschliesslich technisch notwendige Cookies gesetzt: für die Anmeldung und, im Portal, für die gewählte Sprache.',
      ],
    },
    {
      id: 'empfaenger',
      title: 'Wo die Daten liegen und wer sie erhält',
      paragraphs: [
        'Die Daten werden nicht verkauft und nicht zu Werbezwecken weitergegeben. Folgende Dienstleister bearbeiten Daten im Auftrag; damit gelangen Daten nach Deutschland und, bei E-Mail-Versand, KI-Hilfen und der Anmeldung über Google oder GitHub, in die USA:',
      ],
    },
    {
      id: 'rechte',
      title: 'Ihre Rechte',
      paragraphs: [
        `Sie können Auskunft über die zu Ihnen bearbeiteten Daten verlangen, sie berichtigen oder löschen lassen. Schreiben Sie dazu an ${OPERATOR.email}.`,
        'Aufsichtsbehörde ist der Eidgenössische Datenschutz- und Öffentlichkeitsbeauftragte (EDÖB).',
      ],
    },
  ],
} as const satisfies LegalCopy

/** The section of the privacy statement the processor table renders under. */
export const PROCESSORS_SECTION_ID = 'empfaenger'

export const LEGAL_LABELS = {
  updated: 'Stand',
  aiLink: 'KI und Datenschutz',
  aiHref: AI_DISCLOSURE_HREF,
  impressum: 'Impressum',
  privacy: 'Datenschutz',
} as const

interface LegalCopy {
  eyebrow: string
  title: string
  lead: string
  sections: readonly LegalSection[]
}
