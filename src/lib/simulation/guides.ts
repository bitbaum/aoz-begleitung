import type { Guide } from '@bitbaum/sitekit/guide'

/**
 * Every role's work, step by step, and how the product helps with each step.
 *
 * ONE text, three places: the walkthrough of /demo (card and voice), the page
 * of the role on the website (/arbeit/…) and the chooser on the front page. So
 * nothing is promised there that the walkthrough does not show.
 *
 * The steps follow the WORK, not the menu: what a job coach does from the
 * morning until somebody has a job and keeps it. `task` is theirs, `lost` is
 * what slips through without help, `text` is what the product does about it.
 * Every sentence has to stay true when a visitor has already worked in the
 * demo, so no counts and no names besides the persona Selam.
 *
 * Only a type is imported: the recording tool reads this file with plain Node.
 * Changed a sentence? Record it again, see scripts/media/README.md.
 */
export interface RoleGuide extends Guide {
  /** Completes «Ihre Arbeit …». Absent for the client, who has no job here. */
  role?: string
}

const SELAM = '/residents/sim-res-klient'

export const GUIDES: Readonly<Record<string, RoleGuide>> = {
  jobcoach: {
    role: 'als Jobcoach',
    problem: 'Wer interessiert sich für welche Stelle, und wer wartet noch auf eine Antwort?',
    work: 'Sie bringen Menschen in Arbeit und bleiben dran, bis es läuft.',
    steps: [
      {
        as: 'jobcoach',
        path: '/',
        spot: 'next',
        task: 'Sehen, wer Sie zuerst braucht',
        lost: 'Wer am längsten wartet, zwischen Mails, Anrufen und Notizen.',
        text: 'Zuoberst steht der eine nächste Schritt, mit dem Grund. Darunter steht, was danach kommt.',
      },
      {
        as: 'jobcoach',
        path: SELAM,
        spot: 'goals',
        task: 'Verstehen, was jemand kann und will',
        lost: 'Was jemand letzten Monat gesagt hat, und was schon abgemacht ist.',
        text: 'Was Selam erreichen möchte und wer dabei hilft, steht auf einer Seite. So fragt niemand zweimal dasselbe.',
      },
      {
        as: 'jobcoach',
        path: '/opportunities/new',
        spot: 'listing',
        task: 'Passende Stellen finden',
        lost: 'Eine gute Stelle, die nur in Ihrem Postfach liegt.',
        text: 'Tragen Sie eine Stelle einmal ein. Danach sehen sie alle in ihrem Portal, und ein Tipp genügt, um sich zu melden.',
      },
      {
        as: 'jobcoach',
        path: '/opportunities/applications',
        spot: 'applications',
        task: 'Zusammen bewerben',
        lost: 'Wer sich gemeldet hat, und ob schon jemand antwortet.',
        text: 'Hier steht, wer sich für welchen Platz meldet. Übernehmen Sie eine Anfrage, dann weiss das ganze Team, dass Sie sich kümmern.',
      },
      {
        as: 'jobcoach',
        path: '/',
        spot: 'after',
        task: 'Nachfragen, bis es läuft',
        lost: 'Die Bewerbung, auf die nie eine Antwort kam.',
        text: 'Wird es still, erinnert Sie das Portal: beim Betrieb nachfragen, nach dem Gespräch fragen, und nach dem Start hören, wie es läuft.',
      },
    ],
  },
  betreuung: {
    role: 'in der Betreuung',
    problem:
      'Meldungen kommen am Telefon, auf Zetteln und im Treppenhaus. Was davon ist noch offen?',
    work: 'Sie sorgen dafür, dass Menschen gut wohnen und Probleme klein bleiben.',
    steps: [
      {
        as: 'klient',
        path: '/portal/report',
        spot: 'report',
        task: 'Merken, wo etwas nicht stimmt',
        lost: 'Was am Telefon, auf Zetteln und im Treppenhaus gesagt wird.',
        text: 'Es beginnt bei Selam. Etwas ist kaputt, oder es gibt Streit. Selam meldet es hier, jederzeit, auch in anderen Sprachen.',
      },
      {
        as: 'betreuung',
        path: '/',
        spot: 'next',
        task: 'Entscheiden, was zuerst kommt',
        lost: 'Das Leise. Meist kommt zuerst dran, wer laut ist.',
        text: 'Jetzt sind Sie im Team. Zuoberst steht der nächste Schritt, warum er dran ist und wann er erledigt ist.',
      },
      {
        as: 'betreuung',
        path: '/messages',
        spot: 'messages',
        task: 'Antworten',
        lost: 'Eine Frage an jemanden, der gerade Ferien hat.',
        text: 'Alle Nachrichten sind an einem Ort. Sie sehen, wer noch auf eine Antwort wartet, auch wenn jemand im Team fehlt.',
      },
      {
        as: 'betreuung',
        path: '/incidents/sim-inc-1',
        spot: 'ladder',
        task: 'Konflikte früh klären',
        lost: 'Die Abmachung von vor drei Wochen. Hat sie gehalten?',
        text: 'Zu jedem Schritt gehören eine Abmachung und ein Datum. Ist der Tag da, erinnert Sie das Portal ans Nachfragen.',
      },
      {
        as: 'betreuung',
        path: SELAM,
        spot: 'goals',
        task: 'Dranbleiben, auch bei Ferien und Wechsel',
        lost: 'Alles, was nur in Ihrem Kopf ist.',
        text: 'Ihre Vertretung sieht hier, was Selam erreichen möchte, wer hilft und was ansteht.',
      },
    ],
  },
  sozialarbeit: {
    role: 'in der Sozialarbeit',
    problem: 'Welcher Ausweis läuft wann ab, und wer kümmert sich darum?',
    work: 'Sie führen den Fall: Fristen, Unterlagen und alle, die beteiligt sind.',
    steps: [
      {
        as: 'klient',
        path: '/portal/unterlagen',
        spot: 'permit',
        task: 'Fristen kennen, bevor sie ablaufen',
        lost: 'Ein Ausweis, der erst auffällt, wenn er abgelaufen ist.',
        text: 'Selam trägt selbst ein, welcher Ausweis es ist und bis wann er gilt. Nur das, und nichts über das Verfahren.',
      },
      {
        as: 'sozialarbeit',
        path: '/',
        spot: 'next',
        task: 'Rechtzeitig verlängern',
        lost: 'Die Frist in einer Tabelle, die niemand öffnet.',
        text: 'Läuft etwas bald ab, kommt es von selbst auf Ihre Liste, mit Name und Frist. Zuoberst steht, was zuerst dran ist.',
      },
      {
        as: 'sozialarbeit',
        path: '/approvals',
        spot: 'approvals',
        task: 'Angaben prüfen',
        lost: 'Angaben, von denen niemand weiss, ob sie stimmen.',
        text: 'Hier liegen neue Angaben, die noch niemand gesehen hat. Ein Blick, ein Klick, und beide Seiten wissen Bescheid.',
      },
      {
        as: 'sozialarbeit',
        path: SELAM,
        spot: 'goals',
        task: 'Alle Beteiligten zusammenhalten',
        lost: 'Drei Stellen helfen, und keine weiss von der anderen.',
        text: 'Was jemand erreichen möchte und wer dabei hilft, steht zuoberst. So arbeitet niemand am anderen vorbei.',
      },
    ],
  },
  liegenschaften: {
    role: 'bei den Liegenschaften',
    problem: 'Wo ist ein Bett frei, und wer passt in diese Wohnung?',
    work: 'Sie finden für jede Person ein Zimmer und halten die Wohnungen in Ordnung.',
    steps: [
      {
        as: 'liegenschaften',
        path: '/matching',
        spot: 'matching',
        task: 'Das passende Zimmer finden',
        lost: 'Warum gerade diese Wohnung? Nach einem Monat weiss es niemand mehr.',
        text: 'Wählen Sie eine Person, und Sie sehen, welche Wohnung passt und warum. Das ist eine offene Formel, keine künstliche Intelligenz. Sie entscheiden.',
      },
      {
        as: 'klient',
        path: '/portal/report',
        spot: 'report',
        task: 'Erfahren, was kaputt ist',
        lost: 'Der Schaden, von dem alle dachten, er sei gemeldet.',
        text: 'So kommt eine Reparatur zu Ihnen: Selam meldet sie selbst, jederzeit, auch in anderen Sprachen.',
      },
      {
        as: 'liegenschaften',
        path: '/maintenance',
        spot: 'repairs',
        task: 'Reparaturen zu Ende bringen',
        lost: 'Die kleine Reparatur, nach der niemand mehr fragt.',
        text: 'Alle Reparaturen auf einen Blick: was, wo und seit wann. Bleibt eine zu lange liegen, rückt sie auf Ihrer Startseite nach oben.',
      },
      {
        as: 'liegenschaften',
        path: '/inspections',
        spot: 'inspections',
        task: 'Auszüge sauber abschliessen',
        lost: 'Die Abnahme, an die nach dem Auszug niemand denkt.',
        text: 'Zieht jemand aus, steht die Abnahme von selbst auf dieser Liste. So geht keine Wohnung vergessen.',
      },
    ],
  },
  freiwilligenarbeit: {
    role: 'in der Freiwilligenarbeit',
    problem: 'Viele möchten helfen, viele wünschen sich Hilfe. Wer passt zu wem?',
    work: 'Sie bringen Menschen zusammen, die einander weiterhelfen.',
    steps: [
      {
        as: 'freiwilligenarbeit',
        path: '/tandems',
        spot: 'tandems',
        task: 'Wünsche und Angebote zusammenbringen',
        lost: 'Wer Zeit hat, und wer genau das sucht.',
        text: 'Hier sehen Sie, wer ein Tandem sucht. Das Programm schlägt Freiwillige vor, die eine gemeinsame Sprache haben und das Passende anbieten.',
      },
      {
        as: 'klient',
        path: '/portal/tandem',
        spot: 'pair',
        task: 'Für einen guten Start sorgen',
        lost: 'Das erste Treffen, das nie abgemacht wird.',
        text: 'Erst wenn beide Ja sagen, lernen sie sich kennen. Selam sieht dann das nächste Treffen und kann direkt schreiben.',
      },
      {
        as: 'freiwilligenarbeit',
        path: '/opportunities/applications',
        spot: 'applications',
        task: 'Interessierten antworten',
        lost: 'Jemand wollte mitmachen und hat nie etwas gehört.',
        text: 'Wer sich selbst engagieren möchte, meldet sich mit einem Tipp. Wartet jemand zu lange, rückt die Anfrage nach oben.',
      },
      {
        as: 'freiwilligenarbeit',
        path: '/events',
        spot: 'events',
        task: 'Zu Anlässen einladen',
        lost: 'Zusagen auf einer Liste am schwarzen Brett.',
        text: 'Sie laden einmal ein, und hier steht, wer zugesagt hat.',
      },
    ],
  },
  inspektion: {
    role: 'bei Abnahmen und Kontrollen',
    problem: 'Vor Ort auf Papier notieren und am Abend alles abtippen. Muss das sein?',
    work: 'Sie prüfen Wohnungen und halten fest, was Sie sehen.',
    steps: [
      {
        as: 'inspektion',
        path: '/inspections/mine',
        spot: 'visits',
        task: 'Wissen, wo Sie wann sein müssen',
        lost: 'Adresse, Stockwerk und Uhrzeit, verteilt auf mehrere Mails.',
        text: 'Das sind Ihre Termine, mit Adresse und Stockwerk. Der nächste steht zuoberst.',
      },
      {
        as: 'inspektion',
        path: '/inspections/sim-insp-sim-unit-SIM-ZH-A01-1',
        spot: 'results',
        task: 'Vor Ort prüfen und festhalten',
        lost: 'Notizen auf Papier, die Sie am Abend abtippen.',
        text: 'So sieht eine fertige Kontrolle aus. Sie beantworten die Fragen in der Wohnung am Handy. Abtippen müssen Sie nichts mehr.',
      },
      {
        as: 'klient',
        path: '/portal',
        spot: 'home',
        task: 'Niemanden überraschen',
        lost: 'Eine Kontrolle, von der in der Wohnung niemand wusste.',
        text: 'Die Menschen in der Wohnung sehen einen geplanten Besuch hier im Portal, mit Datum, Zeit und Grund.',
      },
    ],
  },
  tandem: {
    role: 'im Tandem',
    problem: 'Ich möchte jemandem helfen. Wie finden wir Zeit füreinander, ohne viel Aufwand?',
    work: 'Sie nehmen sich Zeit für einen Menschen und kommen zusammen voran.',
    steps: [
      {
        as: 'tandem',
        path: '/freiwillig',
        spot: 'pair',
        task: 'Sich regelmässig treffen',
        lost: 'Der Termin, den beide anders im Kopf haben.',
        text: 'Ihr Tandem auf einer Seite. Das nächste Treffen sagen Sie hier zu, oder Sie schlagen eine andere Zeit vor.',
      },
      {
        as: 'tandem',
        path: '/freiwillig/tandem/sim-tandem-persona',
        spot: 'chat',
        task: 'In Kontakt bleiben',
        lost: 'Nachrichten zwischen allen anderen auf dem privaten Handy.',
        text: 'Hier schreiben Sie sich. Ihre private Telefonnummer brauchen Sie dafür nicht herzugeben.',
      },
      {
        as: 'klient',
        path: '/portal/tandem',
        spot: 'pair',
        task: 'Dasselbe Ziel verfolgen',
        lost: 'Was Sie zusammen üben wollten.',
        text: 'So sieht es Selam: dasselbe Treffen, dasselbe Ziel, dieselben Nachrichten.',
      },
    ],
  },
  admin: {
    role: 'in der Leitung',
    problem: 'Was läuft gut, was bleibt liegen, und was berichte ich nach oben?',
    work: 'Sie sorgen dafür, dass nichts liegen bleibt, und geben Rechenschaft.',
    steps: [
      {
        as: 'admin',
        path: '/',
        spot: 'next',
        task: 'Sehen, wo es klemmt',
        lost: 'Was zwischen zwei Abteilungen liegen bleibt.',
        text: 'Als Leitung sehen Sie alle Bereiche zusammen. Was seine Zeit am weitesten überschritten hat, steht zuoberst.',
      },
      {
        as: 'admin',
        path: '/analytics',
        spot: 'figures',
        task: 'Zahlen berichten',
        lost: 'Zahlen, die jemand am Monatsende zusammensucht.',
        text: 'Belegung, Gespräche, Konflikte: Diese Zahlen entstehen aus der täglichen Arbeit. Niemand muss dafür eine Liste führen.',
      },
      {
        as: 'admin',
        path: '/manage/people',
        spot: 'team',
        task: 'Zuständigkeiten klären',
        lost: 'Wer was sehen darf, und wer noch Zugang hat.',
        text: 'Sie legen fest, wer was sieht. Ein Jobcoach zum Beispiel sieht Arbeit und Ausbildung, aber keine Wohnungsverwaltung.',
      },
      {
        as: 'klient',
        path: '/portal',
        spot: 'home',
        task: 'Nahe bei den Menschen bleiben',
        lost: 'Wie es ist, auf eine Antwort zu warten.',
        text: 'Das sehen die Menschen, um die es geht: ihre Ziele, ihre Termine und wer ihnen hilft.',
      },
    ],
  },
  klient: {
    problem: 'Neues Land, neue Sprache, viele Stellen. Wen frage ich, und was kommt als Nächstes?',
    steps: [
      {
        as: 'klient',
        path: '/portal',
        spot: 'home',
        task: 'Wissen, was als Nächstes kommt',
        text: 'Das ist Selams Portal. Zuoberst stehen die eigenen Ziele, der nächste Schritt und wer dabei hilft.',
      },
      {
        as: 'klient',
        path: '/portal/opportunities',
        spot: 'board',
        task: 'Arbeit finden',
        text: 'Hier stehen offene Plätze. Ein Tipp genügt, um sich zu melden.',
      },
      {
        as: 'klient',
        path: '/portal/messages',
        spot: 'messages',
        task: 'Fragen stellen',
        text: 'Fragen gehen direkt an die richtige Person. Selam muss nicht wissen, welche Stelle zuständig ist.',
      },
      {
        as: 'klient',
        path: '/portal/unterlagen',
        spot: 'language',
        task: 'Alles verstehen',
        text: 'Das Portal gibt es in mehreren Sprachen. Probieren Sie es aus: Hier wechseln Sie die Sprache.',
      },
      {
        as: 'jobcoach',
        path: '/',
        spot: 'next',
        task: 'Eine Antwort bekommen',
        text: 'Jetzt die andere Seite. Meldet sich jemand für einen Platz, landet es hier beim Jobcoach. Nichts geht verloren.',
      },
    ],
  },
}

/** The roles with a page of their own on the website. */
export const WORK_ROLES = Object.keys(GUIDES).filter((key) => GUIDES[key].role)

/** `path` if a walkthrough shows it as this persona: the sign-in lands on no other. */
export function guidePath(persona: string, path: unknown): string | null {
  const known = Object.values(GUIDES).some((guide) =>
    guide.steps.some((step) => step.as === persona && step.path === path),
  )
  return known ? String(path) : null
}
