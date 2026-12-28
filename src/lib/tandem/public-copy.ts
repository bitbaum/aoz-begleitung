/**
 * The public tandem registration page, in every public language (B15).
 *
 * Read by people in the city who want to help, before they have any account —
 * so it follows the public-locales mechanism (de unprefixed, `/en/mitmachen`,
 * `/fr/mitmachen`), not the portal dictionaries.
 */

import type { PublicLocaleId } from '@/lib/config/public-locales'
import { TANDEM_COMMITMENT as NEEDS } from '@/lib/config/tandem'
import type { TandemOfferId, TandemSlotId } from '@/lib/config/tandem'

export interface MitmachenCopy {
  title: string
  intro: string
  howTitle: string
  how: string[]
  needsTitle: string
  needs: string[]
  startAgain: string
  safeguardingTitle: string
  safeguarding: string
  firstName: string
  lastName: string
  email: string
  phone: string
  languages: string
  offers: string
  offerDetail: string
  availability: string
  area: string
  areaHint: string
  codeOfConduct: string
  submit: string
  thanks: string
  errors: Record<'RATE_LIMITED' | 'INVALID' | 'FAILED', string>
  offerLabels: Record<TandemOfferId, string>
  slotLabels: Record<TandemSlotId, string>
}

const de: MitmachenCopy = {
  title: 'Tandem: eins zu eins helfen',
  intro:
    'Sie möchten jemandem beim Deutschlernen, beim Lebenslauf oder beim ersten Schritt am Computer helfen? Melden Sie sich hier an.',
  howTitle: 'So läuft es',
  how: [
    'Sie melden sich an.',
    'Die Koordination lädt Sie zu einem Erstgespräch ein. Sie unterschreiben den Verhaltenskodex; für die Arbeit mit Minderjährigen braucht es einen Sonderprivatauszug.',
    'Wir schlagen Ihnen ein Tandem vor. Erst wenn beide zusagen, wird etwas geteilt.',
    'Sie treffen sich. Beide können jederzeit und ohne Begründung beenden.',
  ],
  needsTitle: 'Was es braucht',
  needs: [
    `${NEEDS.meetingsPerMonth} Treffen im Monat, mindestens ${NEEDS.minMonths} Monate lang`,
    `Sie sind mindestens ${NEEDS.minAge} Jahre alt`,
    `Sie sprechen Deutsch auf Niveau ${NEEDS.germanLevel} oder besser`,
  ],
  startAgain: 'Schon dabei? Hier anmelden',
  safeguardingTitle: 'Schutz zuerst',
  safeguarding:
    'Bis Sie geprüft sind, sehen Sie nichts über andere Personen. Danach sehen Sie nur Ihre eigenen Tandems und nur, was die Person selbst teilen möchte.',
  firstName: 'Vorname',
  lastName: 'Nachname',
  email: 'E-Mail',
  phone: 'Telefon (freiwillig)',
  languages: 'Welche Sprachen sprechen Sie?',
  offers: 'Was können Sie anbieten?',
  offerDetail: 'Welches Handwerk oder welcher Sport? (freiwillig)',
  availability: 'Wann haben Sie Zeit?',
  area: 'Wo in der Region? (freiwillig)',
  areaHint: 'Quartier oder Gemeinde, z. B. Altstetten',
  codeOfConduct:
    'Ich habe verstanden, dass ich vor dem ersten Treffen den Verhaltenskodex unterschreibe und mich an ihn halte.',
  submit: 'Anmelden',
  thanks:
    'Danke! Ihre Anmeldung ist eingegangen. Die Koordination meldet sich per E-Mail für ein Erstgespräch.',
  errors: {
    RATE_LIMITED: 'Zu viele Versuche. Bitte versuchen Sie es in einer Stunde erneut.',
    INVALID:
      'Bitte füllen Sie Name und E-Mail aus und wählen Sie je mindestens eine Sprache, ein Angebot und eine Zeit.',
    FAILED: 'Das hat nicht geklappt. Bitte versuchen Sie es später erneut.',
  },
  offerLabels: {
    CONVERSATION: 'Gespräch / Deutsch üben',
    HOMEWORK: 'Hausaufgaben',
    CV_APPLICATIONS: 'Lebenslauf & Bewerbungen',
    COMPUTER: 'Computer & Handy',
    TRADE: 'Ein Handwerk',
    SPORT: 'Sport',
    GETTING_AROUND: 'Sich in der Stadt zurechtfinden',
    PAPERWORK: 'Briefe & Formulare',
    FLAT_SEARCH: 'Wohnungssuche',
    LEISURE: 'Freizeit zusammen',
  },
  slotLabels: {
    WEEKDAY_DAYTIME: 'Werktags tagsüber',
    WEEKDAY_EVENING: 'Werktags abends',
    WEEKEND: 'Wochenende',
  },
}

const en: MitmachenCopy = {
  title: 'Tandem: help someone one to one',
  intro:
    'Would you like to help someone practise German, write a CV or take their first steps on a computer? Sign up here.',
  howTitle: 'How it works',
  how: [
    'You sign up.',
    'The coordination invites you to an introductory talk. You sign the code of conduct; work with minors requires a special criminal-record extract.',
    'We suggest a tandem. Nothing is shared until both of you say yes.',
    'You meet. Either of you can end it at any time without giving a reason.',
  ],
  needsTitle: 'What it takes',
  needs: [
    `${NEEDS.meetingsPerMonth} meetings a month, for at least ${NEEDS.minMonths} months`,
    `You are at least ${NEEDS.minAge} years old`,
    `You speak German at level ${NEEDS.germanLevel} or better`,
  ],
  startAgain: 'Already taking part? Sign in here',
  safeguardingTitle: 'Safeguarding first',
  safeguarding:
    'Until you are vetted you see nothing about anyone. After that you see only your own tandems, and only what the other person chose to share.',
  firstName: 'First name',
  lastName: 'Last name',
  email: 'Email',
  phone: 'Phone (optional)',
  languages: 'Which languages do you speak?',
  offers: 'What can you offer?',
  offerDetail: 'Which trade or sport? (optional)',
  availability: 'When are you free?',
  area: 'Where in the region? (optional)',
  areaHint: 'District or town, e.g. Altstetten',
  codeOfConduct:
    'I understand that I will sign the code of conduct before the first meeting and keep to it.',
  submit: 'Sign up',
  thanks:
    'Thank you! Your registration has arrived. The coordination will email you to arrange an introductory talk.',
  errors: {
    RATE_LIMITED: 'Too many attempts. Please try again in an hour.',
    INVALID:
      'Please fill in your name and email and choose at least one language, one offer and one time.',
    FAILED: 'That did not work. Please try again later.',
  },
  offerLabels: {
    CONVERSATION: 'Conversation / German practice',
    HOMEWORK: 'Homework',
    CV_APPLICATIONS: 'CV & applications',
    COMPUTER: 'Computer & phone',
    TRADE: 'A trade',
    SPORT: 'Sport',
    GETTING_AROUND: 'Getting around the city',
    PAPERWORK: 'Letters & forms',
    FLAT_SEARCH: 'Looking for a flat',
    LEISURE: 'Free time together',
  },
  slotLabels: {
    WEEKDAY_DAYTIME: 'Weekdays, daytime',
    WEEKDAY_EVENING: 'Weekday evenings',
    WEEKEND: 'Weekends',
  },
}

const fr: MitmachenCopy = {
  title: 'Tandem : aider quelqu’un en tête-à-tête',
  intro:
    'Vous aimeriez aider quelqu’un à pratiquer l’allemand, à rédiger un CV ou à faire ses premiers pas sur un ordinateur ? Inscrivez-vous ici.',
  howTitle: 'Comment ça se passe',
  how: [
    'Vous vous inscrivez.',
    'La coordination vous invite à un entretien. Vous signez le code de conduite ; pour travailler avec des mineurs, un extrait spécial du casier judiciaire est requis.',
    'Nous vous proposons un tandem. Rien n’est partagé avant que les deux personnes aient accepté.',
    'Vous vous rencontrez. Chacun peut y mettre fin à tout moment, sans donner de raison.',
  ],
  needsTitle: 'Ce qu’il faut',
  needs: [
    `${NEEDS.meetingsPerMonth} rencontres par mois, pendant au moins ${NEEDS.minMonths} mois`,
    `Vous avez au moins ${NEEDS.minAge} ans`,
    `Vous parlez allemand au niveau ${NEEDS.germanLevel} ou mieux`,
  ],
  startAgain: 'Vous participez déjà ? Connectez-vous ici',
  safeguardingTitle: 'La protection d’abord',
  safeguarding:
    'Tant que vous n’avez pas été vérifié·e, vous ne voyez rien sur personne. Ensuite, vous ne voyez que vos propres tandems, et seulement ce que l’autre personne a choisi de partager.',
  firstName: 'Prénom',
  lastName: 'Nom',
  email: 'E-mail',
  phone: 'Téléphone (facultatif)',
  languages: 'Quelles langues parlez-vous ?',
  offers: 'Que pouvez-vous proposer ?',
  offerDetail: 'Quel métier ou quel sport ? (facultatif)',
  availability: 'Quand êtes-vous disponible ?',
  area: 'Où dans la région ? (facultatif)',
  areaHint: 'Quartier ou commune, p. ex. Altstetten',
  codeOfConduct:
    'J’ai compris que je signerai le code de conduite avant la première rencontre et que je le respecterai.',
  submit: 'M’inscrire',
  thanks:
    'Merci ! Votre inscription est arrivée. La coordination vous écrira pour fixer un entretien.',
  errors: {
    RATE_LIMITED: 'Trop de tentatives. Veuillez réessayer dans une heure.',
    INVALID:
      'Veuillez indiquer votre nom et votre e-mail et choisir au moins une langue, une offre et un moment.',
    FAILED: 'Cela n’a pas fonctionné. Veuillez réessayer plus tard.',
  },
  offerLabels: {
    CONVERSATION: 'Conversation / pratiquer l’allemand',
    HOMEWORK: 'Devoirs',
    CV_APPLICATIONS: 'CV & candidatures',
    COMPUTER: 'Ordinateur & téléphone',
    TRADE: 'Un métier manuel',
    SPORT: 'Sport',
    GETTING_AROUND: 'S’orienter en ville',
    PAPERWORK: 'Lettres & formulaires',
    FLAT_SEARCH: 'Recherche de logement',
    LEISURE: 'Loisirs ensemble',
  },
  slotLabels: {
    WEEKDAY_DAYTIME: 'En semaine, la journée',
    WEEKDAY_EVENING: 'En semaine, le soir',
    WEEKEND: 'Le week-end',
  },
}

const COPY: Record<PublicLocaleId, MitmachenCopy> = { de, en, fr }

export function mitmachenCopy(locale: PublicLocaleId): MitmachenCopy {
  return COPY[locale]
}
