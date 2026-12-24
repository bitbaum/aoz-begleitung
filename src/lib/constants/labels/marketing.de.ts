import { BRAND } from '@/lib/config/brand'
import type { MarketingCopy, MarketingRegisters } from './marketing-types'

/**
 * German: the base every other landing language is translated from.
 *
 * Deliberately absent: numbers. The product is measured by a pilot that has
 * not reported yet, and a page that invents its own evidence would disqualify
 * it with the people it asks for trust. Every line describes something a
 * colleague can open and check. That binds every translation too.
 */
const PLACEMENT_COPY: MarketingCopy = {
  headline: 'Ankommen, wohnen, weiterkommen.',
  subline: `Eine App für ${BRAND.clientTermPlural} und das Team, das sie begleitet. Beide sehen denselben Stand.`,
  ctaPrimary: 'Anmelden',
  ctaNote: 'Zugang erhalten Sie mit der Einladung Ihrer Ansprechperson.',
  ctaDemo: 'Demo öffnen',

  storyTitle: 'Ein Anliegen, zwei Seiten',
  story: [
    {
      side: 'client',
      title: 'Die Heizung geht nicht',
      body: 'Sie meldet es auf dem Handy, in ihrer Sprache.',
    },
    {
      side: 'team',
      title: 'Es liegt im Eingang',
      body: 'Die zuständige Person sieht es am Morgen und übernimmt.',
    },
    {
      side: 'client',
      title: 'Neu für Sie',
      body: 'Sie liest, was daraus geworden ist, ohne nachzufragen.',
    },
  ],

  clientsTitle: `Für ${BRAND.clientTermPlural}`,
  clientsLead: 'Auf dem Handy, in der eigenen Sprache.',
  forClients: [
    {
      icon: 'message',
      title: 'Fragen und Antworten',
      body: 'Eine Nachricht an das Team. Die Antwort kommt am selben Ort zurück.',
    },
    {
      icon: 'alert',
      title: 'Etwas melden',
      body: 'Was kaputt ist oder stört. Man sieht, was daraus wird.',
    },
    {
      icon: 'home',
      title: 'Zuhause',
      body: 'Aufgaben, Regeln und Termine der Wohnung, für alle gleich sichtbar.',
    },
    {
      icon: 'opportunities',
      title: 'Arbeit, Kurse, Engagement',
      body: 'Einen Platz finden, sich bewerben und sehen, wo die Bewerbung steht.',
      module: 'integration',
    },
    {
      icon: 'volunteer',
      title: 'Tandem',
      body: 'Zu zweit üben, was hilft. Beide sagen Ja, bevor etwas geteilt wird.',
      module: 'tandem',
    },
    {
      icon: 'clipboard',
      title: 'Eigene Unterlagen',
      body: 'Versicherung, Ärzt*innen und Fristen selbst festhalten.',
      module: 'personalFacts',
    },
    {
      icon: 'shop',
      title: 'Marktplatz',
      body: 'Sachen und Hilfe weitergeben, von Haus zu Haus.',
      module: 'marketplace',
    },
  ],

  teamTitle: 'Für das Team',
  teamLead: 'Der Tag beginnt mit dem, was wartet.',
  forTeam: [
    {
      icon: 'inbox',
      title: 'Ein Eingang',
      body: 'Nachrichten, Meldungen, Anfragen und Fristen an einem Ort.',
    },
    {
      icon: 'users',
      title: 'Der Mensch im Mittelpunkt',
      body: 'Wohnen, Termine, Ziele und Verlauf auf einer Seite.',
    },
    {
      icon: 'puzzle',
      title: 'Passend platzieren',
      body: 'Vorschläge für freie Zimmer, mit Begründung. Entscheiden tun Menschen.',
    },
    {
      icon: 'building',
      title: 'Die Häuser',
      body: 'Belegung, Reparaturen, Verlegungen und Einzüge.',
    },
    {
      icon: 'scroll',
      title: 'Zusammenleben',
      body: 'Konflikte früh sehen, Schritte festhalten, nachfassen.',
    },
    {
      icon: 'chart',
      title: 'Nachvollziehbar',
      body: 'Jede Platzierung ist protokolliert, jeder Vorschlag erklärt.',
    },
  ],

  languagesTitle: 'In der Sprache, die jemand wirklich liest',

  ethicsTitle: 'Was nie erfasst wird',
  ethicsBody: 'Was nicht erfasst ist, kann niemand gegen einen Menschen verwenden.',
  neverTracked: [
    'Medizinische Diagnosen',
    'Asylverfahren: Stand und Entscheid',
    'Religion und politische Überzeugung',
    'Persönliche Geschichte ohne Wohnbezug',
  ],

  surfaceTitle: 'Alle Bereiche ansehen',
  surfaceStaffNote: '',

  readTitle: 'Zum Nachlesen',
  blogLink: 'Alle Beiträge',
  aiLink: 'Wo KI hilft und was sie nicht sieht',
}

const HOUSEHOLD_COPY: MarketingCopy = {
  headline: 'Die Wohnung, auf die ihr euch einigen könnt.',
  subline: 'Wer putzt, wer hat bezahlt, was gilt? Alles an einem Ort, für alle gleich.',
  ctaPrimary: 'Anmelden',
  ctaNote: 'Du erhältst Zugang mit dem Einladungslink deiner WG.',
  ctaDemo: 'Demo öffnen',

  storyTitle: 'Eine Ausgabe, alle wissen es',
  story: [
    { side: 'client', title: 'Jemand kauft Putzmittel', body: 'Betrag eintragen, fertig.' },
    { side: 'team', title: 'Die Anteile stehen da', body: 'Alle sehen, wer wem was schuldet.' },
  ],

  clientsTitle: 'Im Alltag',
  clientsLead: 'Aufschreiben, abmachen, nachschauen.',
  forClients: [
    {
      icon: 'calendar',
      title: 'Aufgaben',
      body: 'Putzen, Abfall, Einkauf. Wer es gemacht hat, steht da.',
    },
    {
      icon: 'wallet',
      title: 'Ausgaben',
      body: 'Eintragen, und die Anteile sind gerechnet. Man sieht, wer wem was schuldet.',
    },
    {
      icon: 'event',
      title: 'Termine',
      body: 'WG-Abend oder Besprechung, mit Zusagen.',
    },
  ],

  teamTitle: 'Miteinander',
  teamLead: 'Abmachungen, an die sich alle gleich erinnern.',
  forTeam: [
    {
      icon: 'vote',
      title: 'Entscheiden',
      body: 'Vorschlag machen, abstimmen, festhalten.',
    },
    {
      icon: 'scroll',
      title: 'Hausregeln',
      body: 'Was gilt, steht an einem Ort, und jede Änderung ist sichtbar.',
    },
    {
      icon: 'alert',
      title: 'Wenn es klemmt',
      body: 'Etwas ansprechen, bevor es ein Streit wird.',
    },
  ],

  languagesTitle: 'In der Sprache, die ihr wirklich lest',

  ethicsTitle: 'Was nie erfasst wird',
  ethicsBody: 'Eine App für die Wohnung muss nicht wissen, wer ihr seid.',
  neverTracked: [
    'Medizinische Diagnosen',
    'Aufenthaltsstatus',
    'Religion und politische Überzeugung',
    'Wer mit wem streitet, als Bewertung',
  ],

  surfaceTitle: 'Alle Bereiche ansehen',
  surfaceStaffNote: '',

  readTitle: 'Zum Nachlesen',
  blogLink: 'Alle Beiträge',
  aiLink: 'Wo KI hilft und was sie nicht sieht',
}

export const marketingDe: MarketingRegisters = {
  placement: PLACEMENT_COPY,
  household: HOUSEHOLD_COPY,
}
