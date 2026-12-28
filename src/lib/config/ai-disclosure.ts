/**
 * What this product does with AI — the single list every disclosure reads.
 *
 * Until 2026-09-25 the AI was disclosed nowhere but one changelog line: staff
 * typed intake notes into a form assistant, asked a chat assistant about the
 * register, and Einsatzplatz listings were machine-translated, all through
 * free test access at US providers, and no screen said so.
 *
 * The public page (/ki-datenschutz) and the "KI · Testzugang" badge both
 * render from THIS list, so a new AI feature cannot ship undisclosed without
 * someone deciding what to write here — `ai-disclosure.test.ts` checks every
 * call site of the provider is named below.
 */

import { BRAND } from '@/lib/config/brand'

export const AI_DISCLOSURE_HREF = '/ki-datenschutz'

/** Where AI runs today, and on what terms. Placeholders, not a contract. */
export const AI_PROVIDERS_TODAY = [
  { id: 'groq', name: 'Groq', country: 'USA', role: 'erste Wahl' },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    country: 'USA',
    role: 'Ersatz, wenn Groq nicht antwortet',
  },
] as const

/**
 * The provider ids the product may call — exactly the ones disclosed above.
 * `lib/ai/provider.ts` drops every other vendor from the shared chain, so a
 * key set on the box for a vendor nobody disclosed is ignored rather than
 * used. The shared chain also offers Google; it stays off until it is named
 * here and on the public pages.
 */
export const DISCLOSED_AI_PROVIDER_IDS: ReadonlySet<string> = new Set(
  AI_PROVIDERS_TODAY.map((provider) => provider.id),
)

export interface AiSurface {
  /** Source file of the call site — pinned by the disclosure test. */
  source: string
  name: string
  usedBy: string
  sent: string
  neverSent: string
}

export const AI_SURFACES: readonly AiSurface[] = [
  {
    source: 'src/app/api/ai/form-assist/route.ts',
    name: 'Formular-Assistent',
    usedBy: 'Fachpersonen beim Erfassen einer Person oder eines Einsatzplatzes',
    sent: 'Der eingetippte oder eingefügte Text und die aktuellen Formularwerte.',
    neverSent: `Der ${BRAND.clientTermPlural}-Code, die gespeicherten Angaben zu Gesundheit und Unterstützungsbedarf (z. B. medizinische Geräte, Schlafgeräte, Einzelzimmer-Bedarf, Mobilität) und der Bewilligungsweg eines Platzes. Was Fachpersonen selbst in das Eingabefeld tippen, wird übermittelt; Gesundheitsangaben gehören nicht dort hinein.`,
  },
  {
    source: 'src/app/api/ai/chat/route.ts',
    name: 'KI-Assistent (Fragen an die Daten)',
    usedBy: 'Fachpersonen',
    sent: 'Die gestellte Frage sowie Codes, Status, Sprachen, Unterkunft und Vorfall-Kategorien.',
    neverSent: 'Namen und Beschreibungen von Vorfällen.',
  },
  {
    source: 'src/lib/opportunities/translate.ts',
    name: 'Übersetzung von Einsatzplätzen',
    usedBy: `automatisch, für das Portal der ${BRAND.clientTermPlural}`,
    sent: 'Titel, Beschreibung, Hinweis, Zeitangaben und «Ein typischer Tag» eines veröffentlichten Einsatzplatzes.',
    neverSent: 'Angaben zu Personen. Die Angabe zur Bewilligung wird nie maschinell übersetzt.',
  },
  {
    source: 'src/lib/opportunities/extract.ts',
    name: 'Entwurf aus einer Meldung («Ich habe etwas gefunden»)',
    usedBy: `automatisch, wenn ${BRAND.clientTermPlural} im Portal einen Platz melden`,
    sent: 'Der von der Person eingefügte Text und der gemeldete Link — um daraus einen Entwurf für einen Einsatzplatz zu machen, den eine Fachperson prüft.',
    neverSent:
      'Name, Code oder andere Angaben zur meldenden Person, und das Foto eines Aushangs (das liest nur die Fachperson; es wird beim Veröffentlichen gelöscht). Bewilligungsweg und Veröffentlichung entscheidet immer ein Mensch.',
  },
  {
    source: 'src/lib/leads/read-pasted.ts',
    name: 'Stellen aus einer eingefügten E-Mail lesen',
    usedBy: 'Fachpersonen, nur auf Knopfdruck',
    sent: 'Der eingefügte Text mit den Stelleninseraten.',
    neverSent: `Angaben zu ${BRAND.clientTermPlural}. Was gefunden wird, ist ein Vorschlag; aufgenommen wird eine Stelle erst, wenn eine Fachperson es sagt.`,
  },
  {
    source: 'src/app/api/partner/[token]/form-assist/route.ts',
    name: 'Formular-Assistent für Partnerorganisationen',
    usedBy: 'Partnerorganisationen über ihren persönlichen Link',
    sent: 'Der eingefügte Text der Organisation und die aktuellen Werte im Formular für einen Einsatzplatz.',
    neverSent: `Angaben zu ${BRAND.clientTermPlural} und der Bewilligungsweg eines Platzes. Der Platz wartet als Entwurf auf die Freigabe durch eine Fachperson.`,
  },
  {
    source: 'src/app/api/portal/profile/career/extract/route.ts',
    name: 'Laufbahnprofil aus dem eigenen Lebenslauf vorschlagen',
    usedBy: `${BRAND.clientTermPlural} im Portal, nur auf Knopfdruck — die Vorschläge werden erst nach Bestätigung und Speichern übernommen`,
    sent: 'Der Text des Lebenslaufs, den die Person einfügt oder hochgeladen hat.',
    neverSent: `E-Mail-Adressen und Telefonnummern (werden vorher entfernt), der ${BRAND.clientTermPlural}-Code und alle übrigen Angaben aus dem Dossier.`,
  },
  {
    source: 'src/lib/ai/drafts.ts',
    name: 'Hilfe beim Formulieren vorbereiteter Nachrichten',
    usedBy:
      'Fachpersonen, nur auf Knopfdruck und nur in der Demo mit erfundenen Personen. Für echte Personen ist sie aus, bis ein Vertrag mit einem Anbieter besteht',
    sent: 'Der Entwurf und, bei einer Antwort, die letzten Nachrichten, auf die geantwortet wird.',
    neverSent:
      'Die Namen der Beteiligten, E-Mail-Adressen und Telefonnummern (werden vorher entfernt) und alles Übrige aus dem Dossier. Die KI sendet nichts: Die Fachperson liest den Text und sendet ihn selbst.',
  },
]

export const AI_DISCLOSURE_COPY = {
  badge: 'KI · Testzugang',
  badgeTitle: 'KI-Hilfe über kostenlose Testzugänge — was übermittelt wird und an wen',
  pageTitle: 'KI und Datenschutz',
  pageLead:
    'Wo in diesem Produkt KI vorkommt, was ihr übermittelt wird, an wen — und was sich vor dem Regelbetrieb ändert.',
  todayTitle: 'Heute: kostenlose Zugänge, echte Daten',
  today:
    'Die KI-Funktionen laufen heute über kostenlose Testzugänge externer Anbieter in den USA, ohne Auftragsbearbeitungsvertrag und ohne Zusage zu Speicherung oder Training. Die Daten in diesem Produkt sind echt: Was unten als übermittelt steht, sind Angaben über echte Personen.',
  providersTitle: 'Anbieter heute',
  surfacesTitle: 'Wo KI vorkommt',
  sentLabel: 'Übermittelt',
  neverSentLabel: 'Nie übermittelt',
  usedByLabel: 'Genutzt von',
  notTitle: 'Wo keine KI vorkommt',
  not: [
    'Die Zuteilung von Zimmern und Wohnungen: Der Passungswert ist eine offengelegte Formel, keine KI.',
    `Im Portal der ${BRAND.clientTermPlural} spricht niemand mit einer KI. Es gibt genau zwei KI-Hilfen, beide nur auf Wunsch der Person: Meldet sie selbst einen Platz, liest eine KI nur den eingefügten Text und Link, um einen Entwurf vorzubereiten — das steht auf dem Formular, und eine Fachperson prüft den Entwurf. Und wer will, lässt sich aus dem eigenen Lebenslauf Einträge für das Laufbahnprofil vorschlagen; übernommen wird erst nach Bestätigung und Speichern.`,
    'Entscheidungen: Die KI schlägt vor, ein Mensch prüft und entscheidet. Jede von der KI ausgefüllte Angabe ist markiert und lässt sich rückgängig machen.',
  ],
  contractTitle: 'Vor dem Regelbetrieb',
  contract:
    'Bevor eine Organisation das Produkt im Regelbetrieb einsetzt, wird die KI entweder abgeschaltet oder durch ein Modell mit Hosting in der Schweiz bzw. einen Anbieter mit Auftragsbearbeitungsvertrag ersetzt (keine Speicherung, kein Training) — nach Freigabe durch deren Datenschutzstelle.',
  englishTitle: 'In English',
  english:
    'AI appears in these places: a form assistant and a question assistant for staff, the same form assistant for partner organisations posting a place through their own link, a draft made from the text and link a resident pastes when reporting a place they found (the form says so; staff check every draft, and photos are never sent), reading the separate jobs out of a job site e-mail that staff paste, machine translation of job and volunteering listings, help with wording a prepared message (only at the press of a button, and only in the demo with invented people), and — only when a client presses the button — suggestions for their career profile from their own CV, which they confirm before anything is saved. Today it runs on free test access at Groq (USA), with OpenRouter (USA) as a fallback: no contract, no data-processing agreement and no commitment on storage or training. The data in this product is real, so what is sent is about real people. Placement is a published formula, not AI; apart from those two resident-initiated helpers, residents never talk to an AI inside the product; a person reviews every suggestion. Before an organisation uses the product in regular operation, AI is either switched off or replaced by a Swiss-hosted model or a provider under a data-processing agreement. The feedback window on the public pages is a separate service and is described in the privacy statement.',
} as const
