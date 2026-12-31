/**
 * Staff- and partner-side wording for the S1 board (German by decision, as
 * the rest of the staff UI). The resident portal reads i18n keys instead.
 */

import { BRAND } from '@/lib/config/brand'
import { workOf } from '@/lib/config/desks'

export const BOARD_ADMIN_LABELS = {
  // Listing form
  programmeField: 'Programm',
  programmeNone: 'Kein Programm',
  taskMixTitle: 'Was die Arbeit ausmacht',
  taskMixHint:
    'Pro Tätigkeit: Hauptaufgabe, auch dabei oder gehört nicht dazu. «Gehört nicht dazu» nur wählen, wenn es sicher ist — die Person verlässt sich darauf. Leer heisst «nicht bekannt».',
  typicalDayField: 'Ein typischer Tag',
  typicalDayPlaceholder: 'z.B. Morgens in der Küche, nachmittags Gespräche mit Bewohnenden.',

  // Ending an engagement
  endReasonField: 'Grund für das Ende (freiwillig)',
  endReasonNone: 'Regulär beendet / kein Grund',

  // Where a listing came from
  chipFromClient: `Von ${BRAND.clientTerm} gemeldet`,
  chipFromPartner: 'Über Partner-Link',
  chipTaken: 'Vergeben',
  sourceClientTitle: `Von ${BRAND.clientTerm} gemeldet («Ich habe etwas gefunden»)`,
  sourcePartnerTitle: 'Über einen Partner-Link eingegangen',
  sourceReviewHint:
    'Prüfen, Bewilligungsweg festlegen und veröffentlichen — oder nur der Person antworten. Zuständig:',
  deskJob: workOf('JOBCOACH'),
  deskVolunteering: workOf('FREIWILLIGENARBEIT'),
  sourceFinder: 'Gemeldet von',
  sourceFinderGone: 'Person nicht mehr erfasst',
  sourceFinderPrivate:
    'Nur hier sichtbar. Veröffentlicht sehen alle den Platz — ohne den Namen der Person.',
  sourceLink: 'Link',
  sourceText: 'Eingefügter Text',
  sourcePhoto: 'Foto des Aushangs',
  sourcePhotoAlt: 'Foto eines Aushangs, von der Person gesendet',
  sourcePhotoDeleted: 'Wird beim Veröffentlichen oder Archivieren gelöscht.',
  sourceAiDrafted: 'Die Felder hat der KI-Assistent aus Text und Link entworfen — bitte prüfen.',
  sourceNotAiDrafted: 'Ohne KI-Entwurf: Felder bitte aus Link, Text oder Foto ergänzen.',
  partnerRevoked: 'Link widerrufen',

  // Taken
  onOpenBoard: 'Auf dem offenen Board sichtbar.',
  takenBySeats: 'Alle Plätze besetzt — nicht mehr auf dem offenen Board.',
  takenSince: 'Als vergeben markiert seit',
  markTaken: 'Als vergeben markieren',
  reopen: 'Wieder öffnen',

  // Trial check-ins and corrections
  feedbackTitle: 'Rückmeldungen aus Einsätzen',
  feedbackHint:
    'Check-ins nach den ersten Tagen — über die Beschreibung des Platzes, nie über die Person.',
  feedbackEdit: 'Eintrag bearbeiten',
  correctionsPending: 'Korrekturen an Einträgen warten auf Bestätigung.',
  correctionConfirm: 'Korrektur bestätigen und Eintrag bearbeiten',
  correctionDismiss: 'Verwerfen',
  checkInClient: BRAND.clientTerm,
  checkInHost: 'Einsatzort',
  checkInMatch: 'Passte zur Beschreibung',
  checkInMatchYes: 'Ja',
  checkInMatchPartly: 'Teilweise',
  checkInMatchNo: 'Nein',
  checkInContinue: 'Weitermachen',
  checkInContinueYes: 'Ja',
  checkInContinueNo: 'Nein',
  checkInContinueUnsure: 'Noch unklar',
  checkInListingWrong: 'Beschreibung stimmt nicht',

  // Applications made elsewhere (review page)
  externalTitle: 'Anderswo beworben (selbst erfasst)',
  externalHint: `Bewerbungen, die ${BRAND.clientTermPlural} ausserhalb dieses Boards gemacht und selbst eingetragen haben — die neuesten zuerst.`,

  // Partner links (staff)
  partnersNav: 'Partner-Links',
  partnersTitle: 'Partner-Links',
  partnersDescription:
    'Ein Link pro Organisation, ohne Konto: Sie meldet einen Platz, er wartet als Entwurf auf Ihre Freigabe. Sie sieht ihre Einträge, ob sie live sind und wie viele Personen Interesse haben — nie Namen.',
  partnersBack: 'Einsatzplätze',
  partnerNewTitle: 'Neuen Link erstellen',
  partnerNewHint:
    'Der Link wird nur jetzt angezeigt. Gespeichert ist nur ein Fingerabdruck davon; geht er verloren, einfach einen neuen erstellen und den alten widerrufen.',
  partnerOrganisation: 'Organisation',
  partnerOrganisationRequired: 'Bitte die Organisation angeben.',
  partnerIssue: 'Link erstellen',
  partnerIssued: 'Link für',
  partnerLinkLabel: 'Partner-Link',
  partnerShownOnce:
    'Jetzt kopieren und der Organisation schicken — er wird nicht noch einmal angezeigt.',
  partnerListTitle: 'Bestehende Links',
  partnerListEmpty: 'Noch keine Partner-Links.',
  partnerCreated: 'Erstellt',
  partnerLastUsed: 'zuletzt genutzt',
  partnerListings: 'Einträge',
  partnerRevoke: 'Widerrufen',
  partnerRevokeAsk: 'Link wirklich widerrufen?',
  partnerRevokeAskBody:
    'Der Link dieses Partners funktioniert danach nicht mehr. Ein neuer lässt sich jederzeit ausstellen.',

  // Partner page (the organisation reads this)
  partnerPageTitle: 'Plätze melden',
  partnerPageLead:
    'Hier melden Sie einen Platz bei uns. Er wird von unserem Team geprüft und dann veröffentlicht. Sie sehen, ob Ihre Plätze online sind und wie viele Personen Interesse haben.',
  partnerLinkInvalidTitle: 'Dieser Link gilt nicht mehr',
  partnerLinkInvalid:
    'Der Link ist nicht (mehr) gültig. Bitte fragen Sie Ihre Ansprechperson nach einem neuen Link.',
  partnerBusy:
    'Gerade sind viele Meldungen eingegangen. Bitte versuchen Sie es später noch einmal.',
  partnerTitleDescriptionRequired: 'Bitte Titel und Beschreibung angeben.',
  partnerSaveFailed:
    'Der Platz konnte nicht gespeichert werden. Bitte später noch einmal versuchen.',
  partnerSubmitted: 'Danke! Der Platz wartet jetzt auf die Prüfung durch unser Team.',
  partnerPermitNote:
    'Den Bewilligungsweg (Meldeverfahren oder Bewilligung) legt unser Team vor dem Veröffentlichen fest.',
  partnerListingsTitle: 'Ihre Plätze',
  partnerListingsHint:
    'Ob sie online sind und wie viele Personen Interesse haben. Namen sehen nur unsere Fachpersonen.',
  partnerListingsEmpty: 'Sie haben noch keinen Platz gemeldet.',
  partnerStatusDraft: 'Wird geprüft',
  partnerStatusLive: 'Online',
  partnerStatusTaken: 'Vergeben',
  partnerStatusArchived: 'Beendet',
  partnerInterestCount: 'Person(en) mit Interesse oder im Einsatz',
  partnerStartedOn: 'Einsatz gestartet am',
  partnerCheckInDone: 'Danke, Ihre Rückmeldung ist eingegangen.',
  partnerCheckInThanks: 'Danke für Ihre Rückmeldung.',
  partnerActionFailed:
    'Das hat nicht geklappt. Bitte prüfen Sie Ihre Angaben und versuchen Sie es noch einmal.',
  partnerPostTitle: 'Neuen Platz melden',
  partnerPostHint:
    'Sie können ein bestehendes Inserat einfügen und die Felder von der KI ausfüllen lassen — prüfen Sie das Ergebnis vor dem Senden.',
  hostQuestionMatch: 'Hat die Arbeit zur Beschreibung des Platzes gepasst?',
  hostQuestionContinue: 'Soll der Einsatz weitergehen?',
  hostQuestionWrong: 'Etwas in der Beschreibung stimmt nicht',
  hostQuestionNote: 'Was sollten wir an der Beschreibung ändern? (freiwillig)',
  hostCheckInSubmit: 'Rückmeldung senden',
} as const
