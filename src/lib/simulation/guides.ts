/**
 * The walkthroughs of /demo: one short story per role, played in the real
 * product. Each starts from a problem of that person's day and solves it in a
 * few steps, on both sides where the other side is the point.
 *
 * WHY SO SHORT: people finish a tour they chose to start, and few finish one
 * past five steps. So it is offered, never forced, and has five at most.
 *
 * The text is shown AND spoken (`public/demo-voice`, made by
 * `scripts/media/demo-voice.mjs`): one or two sentences somebody would say.
 * Every sentence has to stay true when a visitor has already worked in the
 * demo, so no counts and no names besides the persona Selam.
 *
 * No imports: the voice script reads this file with plain Node.
 */
export interface GuideStep {
  /** Whose screen this is: a key of DEMO_PERSONAS. */
  as: string
  path: string
  /** The part of the page to point at: a `data-guide` value. */
  spot: string
  text: string
}

export interface Guide {
  /** The problem, in the words of the person who has it. */
  problem: string
  steps: readonly GuideStep[]
}

const SELAM = '/residents/sim-res-klient'

export const GUIDES: Readonly<Record<string, Guide>> = {
  jobcoach: {
    problem: 'Wer interessiert sich für welche Stelle, und wer wartet noch auf eine Antwort?',
    steps: [
      {
        as: 'jobcoach',
        path: '/',
        spot: 'next',
        text: 'So beginnt Ihr Tag. Zuoberst steht, was als Nächstes dran ist. Sie müssen nichts zusammensuchen.',
      },
      {
        as: 'jobcoach',
        path: '/opportunities/applications',
        spot: 'applications',
        text: 'Hier sehen Sie, wer sich für welchen Platz interessiert. Übernehmen Sie eine Anfrage, dann weiss das ganze Team, dass Sie sich kümmern.',
      },
      {
        as: 'jobcoach',
        path: '/opportunities/new',
        spot: 'listing',
        text: 'Sie haben eine neue Stelle gefunden? Tragen Sie das Wichtigste ein. Sobald Sie veröffentlichen, sehen alle sie in ihrem Portal.',
      },
      {
        as: 'klient',
        path: '/portal/opportunities',
        spot: 'board',
        text: 'Jetzt sind Sie auf der anderen Seite. So findet Selam einen Platz, auch am Handy und in anderen Sprachen. Ein Tipp genügt, um sich zu melden.',
      },
      {
        as: 'jobcoach',
        path: SELAM,
        spot: 'goals',
        text: 'Zurück bei Ihnen. Hier steht, was Selam erreichen möchte und wer dabei hilft. So ziehen alle am selben Strang.',
      },
    ],
  },
  betreuung: {
    problem:
      'Meldungen kommen am Telefon, auf Zetteln und im Treppenhaus. Was davon ist noch offen?',
    steps: [
      {
        as: 'klient',
        path: '/portal/report',
        spot: 'report',
        text: 'Es beginnt bei Selam. In der Wohnung ist etwas kaputt, oder es gibt Streit. Selam meldet es hier, jederzeit, auch in anderen Sprachen.',
      },
      {
        as: 'betreuung',
        path: '/',
        spot: 'next',
        text: 'Jetzt sind Sie im Team. Zuoberst steht, was als Nächstes dran ist. Darunter alles, was noch offen ist.',
      },
      {
        as: 'betreuung',
        path: '/messages',
        spot: 'messages',
        text: 'Alle Nachrichten sind an einem Ort. Sie sehen, wer noch auf eine Antwort wartet, auch wenn jemand im Team Ferien hat.',
      },
      {
        as: 'betreuung',
        path: '/incidents/sim-inc-1',
        spot: 'ladder',
        text: 'Ein Konflikt hat klare Schritte. Zu jedem gehören eine Abmachung und ein Datum, an dem Sie prüfen, ob sie gehalten hat.',
      },
      {
        as: 'betreuung',
        path: SELAM,
        spot: 'goals',
        text: 'Und wenn Sie einmal ausfallen? Ihre Vertretung sieht hier, was Selam erreichen möchte, wer hilft und was ansteht.',
      },
    ],
  },
  sozialarbeit: {
    problem: 'Welcher Ausweis läuft wann ab, und wer kümmert sich darum?',
    steps: [
      {
        as: 'klient',
        path: '/portal/unterlagen',
        spot: 'permit',
        text: 'Selam trägt selbst ein, welcher Ausweis es ist und bis wann er gilt. Nur das, und nichts über das Verfahren.',
      },
      {
        as: 'sozialarbeit',
        path: '/',
        spot: 'next',
        text: 'Bei Ihnen steht zuoberst, was als Nächstes dran ist. Sie müssen niemandem nachtelefonieren.',
      },
      {
        as: 'sozialarbeit',
        path: '/approvals',
        spot: 'approvals',
        text: 'Hier liegen neue Angaben, die noch niemand gesehen hat. Ein Blick, ein Klick, und beide Seiten wissen Bescheid.',
      },
      {
        as: 'sozialarbeit',
        path: SELAM,
        spot: 'goals',
        text: 'Was jemand erreichen möchte und wer dabei hilft, steht zuoberst. So arbeiten nicht drei Stellen aneinander vorbei.',
      },
    ],
  },
  liegenschaften: {
    problem: 'Wo ist ein Bett frei, und wer passt in diese Wohnung?',
    steps: [
      {
        as: 'liegenschaften',
        path: '/matching',
        spot: 'matching',
        text: 'Wählen Sie eine Person, und Sie sehen, welche Wohnung passt und warum. Das ist eine offene Formel, keine künstliche Intelligenz. Sie entscheiden.',
      },
      {
        as: 'liegenschaften',
        path: '/maintenance',
        spot: 'repairs',
        text: 'Alle Reparaturen auf einen Blick: was, wo, seit wann, und wer sich darum kümmert.',
      },
      {
        as: 'liegenschaften',
        path: '/inspections',
        spot: 'inspections',
        text: 'Zieht jemand aus, steht die Abnahme von selbst auf dieser Liste. So geht keine Wohnung vergessen.',
      },
      {
        as: 'klient',
        path: '/portal/report',
        spot: 'report',
        text: 'Und so kommt eine Reparatur zu Ihnen: Selam meldet sie selbst, jederzeit, auch in anderen Sprachen.',
      },
    ],
  },
  inspektion: {
    problem: 'Vor Ort auf Papier notieren und am Abend alles abtippen. Muss das sein?',
    steps: [
      {
        as: 'inspektion',
        path: '/inspections/mine',
        spot: 'visits',
        text: 'Das sind Ihre Termine, mit Adresse und Stockwerk. Der nächste steht zuoberst.',
      },
      {
        as: 'inspektion',
        path: '/inspections/sim-insp-sim-unit-SIM-ZH-A01-1',
        spot: 'results',
        text: 'So sieht eine fertige Kontrolle aus. Sie beantworten die Fragen in der Wohnung am Handy. Abtippen müssen Sie nichts mehr.',
      },
      {
        as: 'klient',
        path: '/portal',
        spot: 'home',
        text: 'Und die Menschen in der Wohnung? Sie sehen einen geplanten Besuch hier im Portal, mit Datum, Zeit und Grund.',
      },
    ],
  },
  freiwilligenarbeit: {
    problem: 'Viele möchten helfen, viele wünschen sich Hilfe. Wer passt zu wem?',
    steps: [
      {
        as: 'freiwilligenarbeit',
        path: '/tandems',
        spot: 'tandems',
        text: 'Hier sehen Sie, wer ein Tandem sucht. Das Programm schlägt Freiwillige vor, die eine gemeinsame Sprache haben und das Passende anbieten.',
      },
      {
        as: 'klient',
        path: '/portal/tandem',
        spot: 'pair',
        text: 'Erst wenn beide Ja sagen, lernen sie sich kennen. Selam sieht dann das nächste Treffen und kann direkt schreiben.',
      },
      {
        as: 'freiwilligenarbeit',
        path: '/opportunities/applications',
        spot: 'applications',
        text: 'Auch wer sich selbst engagieren möchte, meldet sich mit einem Tipp. Sie sehen es hier und antworten.',
      },
      {
        as: 'freiwilligenarbeit',
        path: '/events',
        spot: 'events',
        text: 'Und die Anlässe: Sie laden ein, und hier steht, wer zugesagt hat. Ganz ohne Liste am schwarzen Brett.',
      },
    ],
  },
  tandem: {
    problem: 'Ich möchte jemandem helfen. Wie finden wir Zeit füreinander, ohne viel Aufwand?',
    steps: [
      {
        as: 'tandem',
        path: '/freiwillig',
        spot: 'pair',
        text: 'Ihr Tandem auf einer Seite. Das nächste Treffen sagen Sie hier zu, oder Sie schlagen eine andere Zeit vor.',
      },
      {
        as: 'tandem',
        path: '/freiwillig/tandem/sim-tandem-persona',
        spot: 'chat',
        text: 'Hier schreiben Sie sich. Ihre private Telefonnummer brauchen Sie dafür nicht herzugeben.',
      },
      {
        as: 'klient',
        path: '/portal/tandem',
        spot: 'pair',
        text: 'Und so sieht es Selam: dasselbe Treffen, dasselbe Ziel, dieselben Nachrichten.',
      },
    ],
  },
  admin: {
    problem: 'Was läuft gut, was bleibt liegen, und was berichte ich nach oben?',
    steps: [
      {
        as: 'admin',
        path: '/',
        spot: 'next',
        text: 'Als Leitung sehen Sie alle Bereiche zusammen. Zuoberst steht, was als Nächstes dran ist.',
      },
      {
        as: 'admin',
        path: '/analytics',
        spot: 'figures',
        text: 'Belegung, Gespräche, Konflikte: Diese Zahlen entstehen aus der täglichen Arbeit. Niemand muss dafür eine Liste führen.',
      },
      {
        as: 'admin',
        path: '/manage/people',
        spot: 'team',
        text: 'Sie legen fest, wer was sieht. Ein Jobcoach zum Beispiel sieht Arbeit und Ausbildung, aber keine Wohnungsverwaltung.',
      },
      {
        as: 'klient',
        path: '/portal',
        spot: 'home',
        text: 'Und das sehen die Menschen, um die es geht: ihre Ziele, ihre Termine und wer ihnen hilft.',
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
        text: 'Das ist Selams Portal. Zuoberst stehen die eigenen Ziele, der nächste Schritt und wer dabei hilft.',
      },
      {
        as: 'klient',
        path: '/portal/opportunities',
        spot: 'board',
        text: 'Selam sucht Arbeit. Hier stehen offene Plätze, und ein Tipp genügt, um sich zu melden.',
      },
      {
        as: 'klient',
        path: '/portal/messages',
        spot: 'messages',
        text: 'Fragen gehen direkt an die richtige Person. Selam muss nicht wissen, welche Stelle zuständig ist.',
      },
      {
        as: 'klient',
        path: '/portal/unterlagen',
        spot: 'language',
        text: 'Und alles gibt es in mehreren Sprachen. Probieren Sie es aus: Hier wechseln Sie die Sprache.',
      },
      {
        as: 'jobcoach',
        path: '/',
        spot: 'next',
        text: 'Jetzt die andere Seite. Meldet sich jemand für einen Platz, landet es hier beim Jobcoach. Nichts geht verloren.',
      },
    ],
  },
}

/** The file name of a step's voice, without its ending. */
export function voiceOf(role: string, step: number): string {
  return `${role}-${step + 1}`
}

/** `path` if a walkthrough shows it as this persona: the sign-in lands on no other. */
export function guidePath(persona: string, path: unknown): string | null {
  const known = Object.values(GUIDES).some((guide) =>
    guide.steps.some((step) => step.as === persona && step.path === path),
  )
  return known ? String(path) : null
}
