/**
 * Authentication and role labels
 */
import { BRAND } from '@/lib/config/brand'
import { titleOf } from '@/lib/config/desks'
import type { PublicLocaleId } from '@/lib/config/public-locales'

/**
 * The German word for each staff role.
 *
 * Every value in `StaffRole` must appear here. A missing entry does not throw
 * and does not fail a type check — the lookup simply falls through and the
 * team roster prints the raw enum, which is how `LIEGENSCHAFTEN` sat in
 * SCREAMING_SNAKE_CASE beside "Betreuung" and "Jobcoach" on the settings page
 * from the day the role was added. Pinned by `role-labels.test.ts`.
 */
export const ROLE_LABELS: Record<string, string> = {
  // NOT "Leitung". ADMIN is the retired role, kept only so existing rows
  // resolve; what it actually grants is ALL_DOMAINS scope plus
  // isSystemAdmin — reconfiguring the product. "Leitung" names an
  // organisational rank AOZ genuinely has (it was recruiting a
  // Programmleiter*in and a Teamleiter*in Betreuung), and a Teamleiter*in
  // Betreuung is deliberately expressible WITHOUT this role: BETREUUNG +
  // ALL_DOMAINS + NOT isSystemAdmin. Labelling ADMIN "Leitung" claimed the
  // rank for the one role that does not confer it, and quietly undercut the
  // three-axis split that exists precisely to avoid a LEITUNG enum value.
  ADMIN: 'Systemadministration',
  BETREUUNG: BRAND.careTeam,
  SOZIALARBEIT: titleOf('SOZIALARBEIT'),
  JOBCOACH: titleOf('JOBCOACH'),
  FREIWILLIGENARBEIT: titleOf('FREIWILLIGENARBEIT'),
  // Runs the buildings, holds no caseload. Named for the stock, not for a
  // care domain — which is the whole reason the role exists.
  LIEGENSCHAFTEN: titleOf('LIEGENSCHAFTEN'),
  // External contractors who inspect units; see role-policy.ts CONTRACTOR_ROLE.
  INSPEKTION: 'Inspektion',
  // S4: a vetted volunteer — not staff. @see role-policy.ts "S4 community"
  TANDEM: 'Tandem-Freiwillige*r',
}

/**
 * How wide someone's view is — the second of the three facts a staff member
 * carries, and the one a team roster actually needs to show.
 *
 * The roster used to print each colleague's login CODE here. A code is the
 * credential, not an identifier, so that was every account's password on one
 * page. What an administrator genuinely needs to know about a colleague is
 * whose files they can open, which is this.
 */
export const SCOPE_LABELS: Record<string, string> = {
  OWN_DOMAIN: 'eigener Bereich',
  ALL_DOMAINS: 'alle Bereiche',
}

/**
 * The access-denied page.
 *
 * A permission denial used to surface as "Etwas ist schiefgelaufen … Bitte
 * versuchen Sie es erneut" — a generic crash telling the person to retry
 * something that can never succeed. A Jobcoach clicking a button the app
 * itself offered would conclude the software was broken. A boundary is not an
 * outage, and it must never be dressed as one.
 */
export const NO_ACCESS_LABELS = {
  eyebrow: 'Kein Zugriff',
  title: 'Diese Seite gehört zu einem anderen Aufgabenbereich.',
  /** Filled with the permission's plain-language description. */
  needs: (what: string) => `Um sie zu öffnen, braucht es die Berechtigung, ${what}.`,
  needsUnknown: 'Ihre Rolle hat für diesen Bereich keine Berechtigung.',
  yourRole: 'Ihre Rolle',
  whoCan: 'Diese Rollen können das',
  /** Named so nobody has to guess whom to ask. */
  askHint:
    'Wenden Sie sich an die Person, die diese Instanz verwaltet, wenn Sie den Zugriff brauchen.',
  backToDashboard: 'Zur Startseite',
  /** NOT "Erneut versuchen": retrying a permission boundary never works. */
  retryIsPointless: 'Erneutes Laden ändert daran nichts — es ist kein Fehler.',
} as const

const LOGIN_LABELS = {
  /**
   * Names who each door is for, so nobody guesses which field is theirs.
   * Reads the register from the brand: hardcoding "Klient*innen" here put AOZ
   * casework language on the shared-flat deployment, in the same change that
   * added the config to stop exactly that.
   */
  audienceHint: `Für Fachpersonen und ${BRAND.clientTermPlural} — ein Login, beide Rollen.`,
  title: 'Anmelden',
  subtitle: 'Mit E-Mail und Passwort anmelden',
  noAccount: 'Noch kein Konto?',
  registerLink: 'Konto erstellen',
  emailVerified: 'E-Mail-Adresse bestätigt. Sie können sich jetzt anmelden.',
  emailVerifyFailed: 'Der Bestätigungslink ist ungültig oder abgelaufen.',
  help: `Bei Problemen wenden Sie sich an die ${BRAND.shortName}-Verwaltung.`,
}

/**
 * The sign-in page's own words in each public language — the part of
 * `LOGIN_LABELS` that `/en/login` and `/fr/login` render. The form fields
 * themselves come translated from AccountKit (`authLabelsFor`).
 *
 * The person word is per brand as well as per language, for the same reason
 * `clientTermPlural` is: "clients" is AOZ's register, a shared flat has
 * flatmates.
 */
export interface LoginCopy {
  title: string
  subtitle: string
  audienceHint: string
  emailVerified: string
  emailVerifyFailed: string
  registerLink: string
  /** Where a person without an account gets one: they register, or open their personal claim link. */
  noAccount: string
  help: string
}

export const LOGIN_COPY: Record<PublicLocaleId, LoginCopy> = {
  de: {
    title: LOGIN_LABELS.title,
    subtitle: LOGIN_LABELS.subtitle,
    audienceHint: LOGIN_LABELS.audienceHint,
    emailVerified: LOGIN_LABELS.emailVerified,
    emailVerifyFailed: LOGIN_LABELS.emailVerifyFailed,
    registerLink: LOGIN_LABELS.registerLink,
    noAccount: LOGIN_LABELS.noAccount,
    help: LOGIN_LABELS.help,
  },
  en: {
    title: 'Sign in',
    subtitle: 'Sign in with email and password',
    audienceHint: `For staff and ${BRAND.abroad.en.clients} — one login, both roles.`,
    emailVerified: 'Email address confirmed. You can sign in now.',
    emailVerifyFailed: 'The confirmation link is invalid or has expired.',
    registerLink: 'Create an account',
    noAccount: 'No account yet?',
    help: `If you have trouble signing in, please contact the ${BRAND.shortName} administration.`,
  },
  fr: {
    title: 'Se connecter',
    subtitle: 'Se connecter avec e-mail et mot de passe',
    audienceHint: `Pour le personnel et les ${BRAND.abroad.fr.clients} — un seul compte, les deux rôles.`,
    emailVerified: 'Adresse e-mail confirmée. Vous pouvez maintenant vous connecter.',
    emailVerifyFailed: 'Le lien de confirmation est invalide ou a expiré.',
    registerLink: 'Créer un compte',
    noAccount: 'Pas encore de compte ?',
    help: `En cas de problème, veuillez vous adresser à l’administration ${BRAND.shortName}.`,
  },
}

export const REGISTER_LABELS = { title: 'Konto erstellen' } as const

export const FORGOT_PASSWORD_LABELS = {
  title: 'Passwort vergessen',
  subtitle: 'Wir senden Ihnen einen Link zum Zurücksetzen.',
  backToLogin: 'Zurück zur Anmeldung',
  // Without account mail no link can arrive: say so, and name the way in that still works.
  unavailable: `Das Zurücksetzen per E-Mail ist gerade nicht verfügbar. Melden Sie sich mit einer anderen Anmeldeart an, oder bitten Sie Ihre Ansprechperson bei ${BRAND.shortName} um einen neuen persönlichen Link.`,
} as const

export const RESET_PASSWORD_LABELS = { title: 'Neues Passwort setzen' } as const

/** /claim — a colleague takes over the staff account provisioned for them. */
export const CLAIM_LABELS = {
  title: 'Konto übernehmen',
  greeting: (name: string) => `Willkommen, ${name}.`,
  subtitle:
    'Legen Sie Ihre E-Mail-Adresse und ein Passwort fest. Danach melden Sie sich wie gewohnt an.',
  invalid:
    'Dieser Link ist ungültig, abgelaufen oder wurde bereits verwendet. Bitten Sie die Verwaltung um einen neuen Link.',
  toLogin: 'Zur Anmeldung',
  haveAccount: 'Ich habe schon ein Konto',
  signedIn: 'Sie sind schon angemeldet. Dieser Zugang kommt zu Ihrem Konto dazu.',
  addToAccount: 'Zugang übernehmen',
} as const

/** /settings — issuing and revoking claim links per colleague. */
export const CLAIM_INVITE_LABELS = {
  action: 'Übernahme-Link',
  actionHint:
    'Persönlichen Link erstellen, mit dem diese Person ihr Konto übernimmt (einmalig, 14 Tage gültig).',
  creating: 'Wird erstellt...',
  revoke: 'Widerrufen',
  revoked: 'Link widerrufen.',
  validUntil: (date: string) => `Gültig bis ${date}. Nur an diese Person weitergeben.`,
  failed: 'Link konnte nicht erstellt werden.',
  alreadyClaimed: 'Diese Person hat ihr Konto bereits übernommen.',
  clientNeedsEmail: 'Zum Einrichten braucht die Person eine eigene E-Mail-Adresse.',
} as const

/** Taking an access back, on the client's file and in the team list. */
export const ACCESS_LABELS = {
  title: 'Zugang',
  claimed: 'Meldet sich selbst an.',
  notClaimed: 'Noch kein eigener Zugang.',
  simulated: 'Demo-Person: Es gibt keine echte Anmeldung.',
  reset: 'Zugang zurücksetzen',
  resetTitle: (name: string) => `Zugang von ${name} zurücksetzen?`,
  resetMessage:
    'Passwort, zweiter Faktor und E-Mail-Adresse werden gelöscht, alle Geräte abgemeldet. Danach geben Sie der Person einen neuen Link. Einträge bleiben erhalten.',
  resetDone: 'Zurückgesetzt. Geben Sie der Person jetzt einen neuen Link.',
  failed: 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.',
  exit: 'Austritt erfassen',
  exitTitle: (name: string) => `Austritt von ${name} erfassen?`,
  exitMessage:
    'Die Akte bleibt erhalten und lässt sich wieder öffnen. Offene Links werden ungültig. Wer sich schon selbst anmeldet, kann das Portal weiter öffnen.',
  exitBlocked: 'Austritt ist möglich, sobald der Aufenthalt in der Unterkunft beendet ist.',
  restore: 'Wieder aufnehmen',
  exited: 'Ausgetreten.',
} as const

/** The account page (/konto, /portal/konto): AccountKit's panel around AOZ's words. */
export const ACCOUNT_SECURITY_LABELS = {
  title: 'Anmeldung & Sicherheit',
  description: 'Passwort, Passkeys, zweiter Faktor und verknüpfte Anmeldungen.',
  // Nobody deletes their own login: identities are provisioned and retired by AOZ.
  deletion: (org: string) =>
    `Ihren Zugang hat die ${org}-Verwaltung eingerichtet. Aufheben kann ihn nur sie.`,
  help: 'Hilfe und Kontakt',
  simulated: 'In der Demo gibt es keine echte Anmeldung. Hier stehen sonst Passwort und Passkeys.',
} as const
