import { BRAND } from '@/lib/config/brand'

/**
 * Staff-side copy for a staff member's own profile on /konto — what clients
 * see about them on «Mein Team». German, like every staff surface.
 */
export const STAFF_PROFILE_LABELS = {
  title: `Mein Profil für ${BRAND.clientTermPlural}`,
  intro: `So sehen Ihre ${BRAND.clientTermPlural} Sie unter «Mein Team». Schreiben Sie nichts, was Sie nicht allen zeigen würden, die Sie begleiten.`,
  name: 'Name',
  bio: 'Über mich',
  bioHint: 'Ein, zwei Sätze — was Sie tun und wobei Sie helfen.',
  languages: 'Sprachen',
  languagesHint: 'Mit Komma getrennt, z. B. Deutsch, Englisch, Tigrinya',
  reachability: 'Erreichbarkeit',
  reachabilityHint: 'z. B. Mo–Do 9–12 Uhr, am besten über Nachrichten',
  save: 'Speichern',
  saved: 'Gespeichert.',
  errors: {
    signedOut: 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.',
    borrowedView:
      'In einer geliehenen Ansicht kann das Profil nicht geändert werden — nur die Person selbst.',
    tooLong: 'Bitte kürzer fassen.',
    name: 'Bitte einen Namen mit mindestens 2 Zeichen eintragen.',
    saveFailed: 'Speichern hat nicht geklappt. Bitte nochmals versuchen.',
  },
  ownClient: {
    title: `Selbst ${BRAND.clientTerm} sein`,
    intro: `Öffnen Sie eine eigene Seite als ${BRAND.clientTerm}, mit derselben Anmeldung. Oben rechts im Menü wechseln Sie zwischen beiden Ansichten.`,
    open: `Als ${BRAND.clientTerm} beginnen`,
    go: 'Zu meinem Bereich',
  },
  audit: `Eigenes Profil für ${BRAND.clientTermPlural} geändert`,
} as const
