/**
 * Opportunities admin labels (German, Swiss spelling).
 *
 * Enum labels live in `lib/config/opportunities.ts` — this file is page copy
 * only, so a status never gets a second wording here.
 */

import { BRAND } from '@/lib/config/brand'
import { OPPORTUNITY_STAFF_NAME } from '@/lib/config/opportunities'
import type { IntegrationBoardId } from '@/lib/config/integration-boards'
import { sinceDaysPhrase } from './helpers'

export const OPPORTUNITIES_ADMIN_LABELS = {
  pageTitle: OPPORTUNITY_STAFF_NAME,
  // Names all four kinds. It listed only the two unpaid ones, which was
  // accurate until work became something this board can hold — the same shape
  // as a nav group keeping its name after its contents changed.
  pageDescription:
    'Arbeitsstellen, Praktika, Freiwilligenarbeit und gemeinnützige Einsätze — wo es Plätze gibt und wer gerade wohin unterwegs ist.',
  newAction: '+ Einsatzplatz',
  suggestionsAction: 'Neue Stellen',
  createTitle: 'Einsatzplatz erfassen',
  createDescription:
    'Inserat einfügen oder das Wichtigste eintragen. Veröffentlichte Plätze sehen alle sofort in ihrem Portal.',
  editTitle: 'Einsatzplatz bearbeiten',
  detailBack: OPPORTUNITY_STAFF_NAME,

  statTotal: 'Plätze',
  statPublished: 'Veröffentlicht',
  statDrafts: 'Entwürfe',
  statActivePeople: 'Laufende Einsätze',
  statOpenThreads: 'Offene Bewerbungen',
  statAwaiting: 'Wartet auf Antwort',

  // Somebody put their own hand up and nobody has replied. Deliberately its
  // own vocabulary rather than a shade of "offen": every other thread on this
  // board is waiting on a process, this one is waiting on a person.
  awaitingAnswer: 'Wartet auf Antwort',
  // A STAFF proposal and the client's answer to it. The opposite direction to
  // awaitingAnswer: here the next move is the CLIENT's.
  proposalPending: 'Vorgeschlagen · Antwort offen',
  proposalAccepted: `${BRAND.clientTerm} ist interessiert`,
  proposalDeclined: `Von der ${BRAND.clientTerm} abgelehnt`,
  proposalWithdrawn: 'Interesse zurückgezogen',
  awaitingSince: sinceDaysPhrase,
  awaitingHint:
    'Diese Person hat sich selbst gemeldet. Bis jemand antwortet, gilt das nicht als Arbeitsmarktkontakt — und die Meldung bleibt in der Aufgabenliste.',
  selfReported: 'Selbst gemeldet',

  // A client's own threads, on their dossier
  residentThreadsTitle: 'Einsätze & Bewerbungen',
  residentThreadsEmpty: 'Noch nichts — weder zugeordnet noch selbst gemeldet.',
  // Propose a place from the dossier — the same staff-attached thread as
  // «Person zuordnen» on a listing, started from the person instead.
  proposePlace: 'Platz vorschlagen',
  proposePlaceHint:
    'Ein veröffentlichter Einsatzplatz, dem diese Person noch nicht zugeordnet ist.',
  proposePlaceOption: 'Einsatzplatz wählen …',
  proposePlaceNone: 'Kein weiterer veröffentlichter Einsatzplatz in Ihrem Bereich.',
  openListing: 'Zum Platz',

  // The two halves of the domain. "Freiwilligenarbeit" is deliberately the SAME
  // word `/learning` uses — a term that differs between two staff surfaces is
  // how a shared vocabulary rots. The job half differs on purpose: `/learning`
  // holds qualifications, this board holds places.
  boardSwitcherLabel: 'Bereich',
  boards: {
    overview: 'Alle Plätze',
    job: 'Arbeit & Praktikum',
    volunteering: 'Freiwilligenarbeit',
  } satisfies Record<IntegrationBoardId, string>,

  filterAll: 'Alle',
  filterKind: 'Art',
  filterStatus: 'Stand',
  filterSearch: 'Suche',
  filterSearchPlaceholder: 'Titel, Organisation oder Ort…',
  filterReset: 'Filter zurücksetzen',
  apply: 'Anwenden',

  emptyTitle: 'Noch keine Einsatzplätze erfasst.',
  emptyBody: `Tragen Sie den ersten Platz ein — eine Organisation, ein Ort, ein paar Stunden pro Woche. Danach können Sie ${BRAND.clientTermPlural} zuordnen und sehen, wo alle stehen.`,
  emptyAction: 'Ersten Einsatzplatz erfassen',
  noResults: 'Keine passenden Einsatzplätze.',

  // Listing detail
  sectionDetails: 'Der Platz',
  sectionEssentials: 'Das Wichtigste',
  sectionWhen: 'Zeiten und Plätze',
  sectionWhenHint: 'Tage, Beginn, Ende, Anzahl',
  sectionRequirementsHint: 'Deutsch, Programm, Hinweis',
  sectionTasksHint: 'Aufgaben, ein typischer Tag',
  sectionContactHint: 'Wer Auskunft gibt',
  sectionRequirements: 'Voraussetzungen',
  sectionContact: 'Kontakt',
  sectionApplicants: 'Wer ist unterwegs',
  requirementsHint:
    'Diese Angaben beschreiben, was der Platz verlangt. Ob er zu einer Person passt, entscheiden Sie — der Platz prüft keinen Aufenthaltsstatus.',
  germanLevel: 'Deutschniveau',
  germanLevelAny: 'Kein Niveau vorausgesetzt',
  permitRequirement: 'Bewilligung',
  permitRequirementChoose: 'Bitte wählen …',
  permitRequirementWorkHint:
    'Bei bezahlter Arbeit und Praktika vor dem Veröffentlichen wählen. Noch offen? Dann als Entwurf speichern.',
  requirementNote: 'Hinweis zu den Voraussetzungen',
  organisation: 'Organisation',
  directoryEntry: 'Im Adressverzeichnis',
  directoryEntryField: 'Eintrag im Adressverzeichnis (optional)',
  directoryEntryNone: '— kein Eintrag —',
  directoryEntryUnknown: 'Dieser Verzeichniseintrag existiert nicht (mehr).',
  location: 'Ort',
  schedule: 'Zeiten',
  hoursPerWeek: 'Stunden pro Woche',
  seats: 'Plätze',
  seatsFree: 'frei',
  seatsUnknown: 'Anzahl offen',
  seatsFull: 'Besetzt',
  peopleUnderway: 'unterwegs',
  open: 'Öffnen',
  startsAt: 'Start',
  endsAt: 'Ende',
  contactName: 'Ansprechperson',
  contactEmail: 'E-Mail',
  contactPhone: 'Telefon',
  website: 'Webseite',
  titleField: 'Titel',
  titlePlaceholder: 'z.B. Mittagstisch im Quartiertreff',
  descriptionField: 'Beschreibung',
  kindField: 'Art',

  // Applicants
  addApplicant: 'Person zuordnen',
  addApplicantHint: 'Wer hat Interesse an diesem Platz?',
  addApplicantEmpty: 'Alle betreuten Personen sind diesem Platz bereits zugeordnet.',
  // The empty first option of the picker. A select with no empty option
  // submits whoever sorts first — that attached Max by accident, live.
  choosePersonOption: 'Person wählen …',
  applicantsEmpty: 'Noch niemand zugeordnet.',
  applicantNote: 'Notiz',
  applicantNotePlaceholder: 'Kurz: was ist der nächste Schritt?',
  decline: 'Absagen',
  stageChanged: 'Zuletzt geändert',
  supportedBy: 'Begleitet von',
  supportedByNobody: 'Niemand zugewiesen',
  hoursOnEnd: 'Geleistete Stunden (optional)',
  noNextStep: 'Abgeschlossen — kein weiterer Schritt.',
  windDownOnly: 'Platz nicht veröffentlicht — nur noch abschliessen oder absagen.',
  // A person is only ever put forward onto a place that is on offer.
  // @see mayAttachPeople in lib/opportunities/pipeline.ts
  attachNeedsPublish: 'Erst veröffentlichen, dann Personen zuordnen.',
  attachArchived: 'Dieser Platz ist archiviert. Es können keine Personen mehr zugeordnet werden.',

  // What a refused save says. RETURNED to the form, never thrown — a throw
  // reaches the error boundary and says "Etwas ist schiefgelaufen" instead.
  refusals: {
    attachNotPublished:
      'Personen können nur einem veröffentlichten Einsatzplatz zugeordnet werden. Erst veröffentlichen, dann Personen zuordnen.',
    listingNotPublished:
      'Dieser Einsatzplatz ist nicht veröffentlicht. Bestehende Bewerbungen können nur noch abgeschlossen oder abgesagt werden.',
    illegalTransition: (from: string, to: string, options: readonly string[]) =>
      options.length > 0
        ? `Von «${from}» geht es nicht direkt zu «${to}». Möglich ist: ${options.join(', ')}.`
        : `«${from}» ist abgeschlossen — es gibt keinen weiteren Schritt.`,
    applicationNotFound: 'Bewerbung nicht gefunden. Laden Sie die Seite neu.',
    listingNotFound: 'Einsatzplatz nicht gefunden. Laden Sie die Seite neu.',
    stageChangeFailed: 'Der Stand konnte nicht geändert werden. Bitte versuchen Sie es erneut.',
    attachFailed: 'Die Person konnte nicht zugeordnet werden. Bitte versuchen Sie es erneut.',
    choosePerson: 'Bitte wählen Sie eine Person aus.',
    choosePlace: 'Bitte wählen Sie einen Einsatzplatz aus.',
  },

  // The review page — every application on this board, by stage.
  reviewTitle: 'Bewerbungen',
  reviewDescription:
    'Alle Bewerbungen und Anfragen in Ihrem Bereich, nach Stand geordnet. Wer auf eine Antwort wartet, steht zuoberst.',
  reviewListingFilter: 'Einsatzplatz',
  reviewAllListings: OPPORTUNITY_STAFF_NAME,
  reviewEmpty: 'In diesem Bereich gibt es noch keine Bewerbungen.',
  reviewEmptyFiltered: 'Auf diesem Einsatzplatz gibt es noch keine Bewerbungen.',
  reviewSince: sinceDaysPhrase,
  reviewClaim: 'Übernehmen',
  reviewOpenListing: 'Alle Bewerbungen auf diesem Platz',
  evidenceCreated: 'Nachweis erstellt',
  evidenceHint: 'Beim Start entsteht automatisch ein Eintrag in «Kurse & Nachweise».',

  // The assistant bar. Its defaults describe an intake interview, which on
  // this form told a coach to "describe the Aufnahmegespräch" above a box for
  // pasting a job advertisement — and offered «doch Nichtraucherin» as an
  // example edit. Every field on this form describes a PLACE.
  aiFillTitle: 'Aus einem Inserat ausfüllen',
  aiFillHint:
    'Inserat, E-Mail oder Telefonnotiz einfügen — das Formular wird ausgefüllt. Prüfen Sie jede Angabe, bevor Sie speichern. Den Bewilligungsweg setzen Sie selbst.',
  aiFillPlaceholder: 'Inserat, E-Mail oder Notiz aus dem Telefonat hier einfügen …',
  aiRefineTitle: 'Angaben anpassen',
  aiRefineHint:
    'Sagen Sie, was anders sein soll, fügen Sie weitere Angaben ein — oder lassen Sie sich Verbesserungen vorschlagen. Leere Felder werden ergänzt, der Rest bleibt stehen.',
  aiRefinePlaceholder:
    'z.B. «Beschreibung schreiben» oder «Start ist der 1. Oktober, 8 Stunden pro Woche»',

  save: 'Speichern',
  saveDraft: 'Als Entwurf speichern',
  saving: 'Wird gespeichert…',
  cancel: 'Abbrechen',
  publish: 'Veröffentlichen',
  archive: 'Archivieren',
  archiveOpenThreads: (count: number) =>
    count === 1
      ? 'Eine Person ist noch im Gespräch für diesen Platz. Beim Archivieren erfährt sie, dass er nicht mehr verfügbar ist.'
      : `${count} Personen sind noch im Gespräch für diesen Platz. Beim Archivieren erfahren sie, dass er nicht mehr verfügbar ist.`,
  edit: 'Bearbeiten',
} as const
