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
 * `points` and `try` are read, never spoken. The job coach follows ONE case from
 * the first wish to the first weeks at work, so it may have more steps.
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
        text: 'Zuoberst steht der nächste Schritt und warum er dran ist. Wo es geht, ist die Nachricht dazu schon geschrieben. Sie lesen, ändern, was Sie möchten, und senden.',
        points: [
          'Der Grund steht dabei: wer wartet, und seit wann',
          '«Später» legt den Schritt weg, und er kommt von selbst wieder',
          'Darunter steht, was danach dran ist',
        ],
        try: 'Lesen Sie den ersten Schritt. Was würden Sie heute dafür tun?',
      },
      {
        as: 'jobcoach',
        path: '/opportunities/suggestions',
        spot: 'leads',
        task: 'Stellen finden, ohne zu suchen',
        lost: 'Der halbe Vormittag auf Stellenportalen, und alles von Hand abtippen.',
        text: 'Neue Stellen kommen jeden Tag von selbst auf diese Liste. Zuoberst steht, was Ihre Leute suchen. Ein Ja genügt, und die Stelle ist ausgeschrieben. Mit einem Nein ist sie weg.',
        points: [
          'Bei jeder Stelle steht, für wie viele Ihrer Leute sie passt',
          'Eine Liste aus einer Mail fügen Sie einfach ein',
          'Ohne Ihr Ja wird nichts veröffentlicht',
        ],
        try: 'Sagen Sie Ja zu einer Stelle.',
      },
      {
        as: 'jobcoach',
        path: '/opportunities/matching',
        spot: 'jobmatch',
        task: 'Menschen und Stellen zusammenbringen',
        lost: 'Die gute Stelle, bei der niemand an die richtige Person gedacht hat.',
        text: 'Das Portal vergleicht, was die Leute arbeiten möchten, mit allen offenen Stellen. Sie sehen, wer wohin passt und warum. Fehlt noch etwas, zum Beispiel beim Deutsch, steht das auch dabei.',
        points: [
          'Verglichen wird nur, was jemand selbst angegeben hat',
          'Das ist eine einfache Regel, keine künstliche Intelligenz',
          'Vorgeschlagen wird erst, wenn Sie es sagen',
        ],
        try: 'Schlagen Sie jemandem eine Stelle vor.',
      },
      {
        as: 'klient',
        path: '/portal/opportunities',
        spot: 'board',
        task: 'Selam erfährt es sofort',
        lost: 'Anrufe, die niemand abnimmt, und Briefe, die niemand versteht.',
        text: 'Wir begleiten Selam. Passt eine neue Stelle, bekommt Selam eine Nachricht und sieht sie hier, mit dem Grund. Ein Tipp genügt für Ja oder Nein, auch in anderen Sprachen.',
        points: [
          'Ohne Selams Ja geht keine Bewerbung hinaus',
          'Selam kann sich auch selbst für eine Stelle melden',
        ],
        try: 'Antworten Sie als Selam auf einen Vorschlag.',
      },
      {
        as: 'jobcoach',
        path: `${SELAM}?tab=integration`,
        spot: 'readiness',
        task: 'Auf die Bewerbung vorbereiten',
        lost: 'Ob der Lebenslauf stimmt und ob das Gespräch geübt ist.',
        text: 'Hier steht, was Selam schon hat und was noch hilft. Selam übt die Fragen aus dem Vorstellungsgespräch auf dem Handy, und Sie lesen die Antworten. Ihre Rückmeldung zum Lebenslauf ist schon geschrieben.',
        points: [
          'Das Portal nennt, was im Lebenslauf fehlt',
          'Auch die Regeln bei der Arbeit sind einfach erklärt',
          'Es gibt keine Note: Bewerben geht jederzeit',
        ],
        try: 'Senden Sie Selam eine Rückmeldung zum Lebenslauf.',
      },
      {
        as: 'jobcoach',
        path: '/opportunities/sim-offer-warehouse',
        spot: 'applicants',
        task: 'Die Bewerbung schreiben',
        lost: 'Eine Stunde pro Bewerbung, jedes Mal von vorn.',
        text: 'Selam hat Ja gesagt, also ist der Brief an den Betrieb schon da: aus Selams Profil, mit dem Lebenslauf dazu. Er öffnet sich in Ihrem Mailprogramm, fertig ausgefüllt.',
        points: [
          'Im Brief steht nur, was im Profil steht',
          'Den Lebenslauf laden Sie als PDF herunter',
          'Sie senden selbst, das Portal schreibt niemandem ohne Sie',
        ],
        try: 'Ändern Sie einen Satz im Brief.',
      },
      {
        as: 'jobcoach',
        path: '/opportunities/applications',
        spot: 'applications',
        task: 'Den Überblick behalten',
        lost: 'Wer sich wo beworben hat, und wie es steht.',
        text: 'Hier stehen alle Bewerbungen und wie weit sie sind. Beginnt jemand mit der Arbeit, entsteht der Nachweis für Ihren Bericht von selbst.',
        points: [
          'Wer auf eine Antwort wartet, steht zuoberst',
          'Sie sehen, was Sie übernommen haben',
          'Bei Ferien kann jemand anderes übernehmen',
        ],
      },
      {
        as: 'jobcoach',
        path: '/opportunities/sim-offer-kitchen',
        spot: 'applicants',
        task: 'Nachfragen, wenn es still wird',
        lost: 'Die Bewerbung, auf die nie eine Antwort kam.',
        text: 'Zu jeder Person ist der nächste Brief schon da: die erste Antwort, die Nachfrage beim Betrieb, die Frage nach dem Gespräch. Wird es still, erinnert Sie das Portal.',
        points: [
          'Die Nachfrage nennt das Datum der ersten Bewerbung',
          'Nach einem Gespräch ist es die Frage: Wie war es?',
          'Nach der Zusage: Fehlt noch etwas für den Start?',
        ],
      },
      {
        as: 'jobcoach',
        path: '/',
        spot: 'after',
        task: 'Dranbleiben, bis es läuft',
        lost: 'Wie es drei Wochen nach dem Start wirklich geht.',
        text: 'Zurück auf der Startseite. Auch nach dem ersten Arbeitstag bleibt das Portal dran und schlägt vor, nachzufragen. So sehen Sie früh, wenn etwas nicht stimmt.',
        points: [
          'Was erledigt ist, verschwindet von selbst',
          'Was Sie weggelegt haben, kommt am gewählten Tag zurück',
        ],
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
        points: [
          'Selam muss nicht wissen, welche Stelle zuständig ist',
          'Selam sieht danach, ob sich jemand kümmert',
        ],
      },
      {
        as: 'betreuung',
        path: '/',
        spot: 'next',
        task: 'Entscheiden, was zuerst kommt',
        lost: 'Das Leise. Meist kommt zuerst dran, wer laut ist.',
        text: 'Jetzt sind Sie im Team. Zuoberst steht der nächste Schritt und warum er dran ist. Haben Sie lange nicht mit jemandem gesprochen, ist die Einladung schon geschrieben.',
        points: [
          'Dringendes steht rot zuoberst',
          'Nachrichten gehen auch in der Sprache der Person mit',
          '«Später» legt etwas weg, ohne es zu vergessen',
        ],
        try: 'Lesen Sie den ersten Schritt.',
      },
      {
        as: 'betreuung',
        path: '/messages',
        spot: 'messages',
        task: 'Antworten',
        lost: 'Eine Frage an jemanden, der gerade Ferien hat.',
        text: 'Alle Nachrichten sind an einem Ort. Sie sehen, wer noch auf eine Antwort wartet, auch wenn jemand im Team fehlt.',
        points: [
          'Kein privates Handy nötig',
          'Wer Ferien hat, wird vertreten, und nichts bleibt liegen',
        ],
        try: 'Öffnen Sie eine Nachricht.',
      },
      {
        as: 'betreuung',
        path: '/incidents/sim-inc-1',
        spot: 'ladder',
        task: 'Konflikte früh klären',
        lost: 'Die Abmachung von vor drei Wochen. Hat sie gehalten?',
        text: 'Zu jedem Schritt gehören eine Abmachung und ein Datum. Ist der Tag da, erinnert Sie das Portal ans Nachfragen.',
        points: [
          'Vom Gespräch bis zur letzten Stufe, immer der Reihe nach',
          'Alle im Team sehen, was schon versucht wurde',
          'Eine Abmachung steht in den Worten der Beteiligten',
        ],
      },
      {
        as: 'betreuung',
        path: SELAM,
        spot: 'goals',
        task: 'Dranbleiben, auch bei Ferien und Wechsel',
        lost: 'Alles, was nur in Ihrem Kopf ist.',
        text: 'Ihre Vertretung sieht hier, was Selam erreichen möchte, wer hilft und was ansteht.',
        points: [
          'Bei jedem Ziel steht, wer hilft',
          'Darunter: Wohnen, Arbeit und Unterlagen, je nach Ihrer Aufgabe',
        ],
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
        points: [
          'Das Datum genügt, ein Foto braucht es nicht',
          'Selam sieht, ob die Angabe schon geprüft ist',
        ],
      },
      {
        as: 'sozialarbeit',
        path: '/',
        spot: 'next',
        task: 'Rechtzeitig verlängern',
        lost: 'Die Frist in einer Tabelle, die niemand öffnet.',
        text: 'Läuft etwas bald ab, kommt es von selbst auf Ihre Liste, mit Name und Frist. Die Nachricht an die Person ist schon geschrieben, auch in ihrer Sprache.',
        points: [
          'Sie lesen, ändern, was Sie möchten, und senden',
          'Kommt nichts zurück, erinnert Sie das Portal nach einer Woche',
        ],
        try: 'Lesen Sie den ersten Schritt.',
      },
      {
        as: 'sozialarbeit',
        path: '/approvals',
        spot: 'approvals',
        task: 'Angaben prüfen',
        lost: 'Angaben, von denen niemand weiss, ob sie stimmen.',
        text: 'Hier liegen neue Angaben, die noch niemand gesehen hat. Ein Blick, ein Klick, und beide Seiten wissen Bescheid.',
        points: [
          '«Geprüft» heisst: Jemand hat es angesehen',
          'Stimmt etwas nicht, fragen Sie direkt nach',
        ],
      },
      {
        as: 'sozialarbeit',
        path: SELAM,
        spot: 'goals',
        task: 'Alle Beteiligten zusammenhalten',
        lost: 'Drei Stellen helfen, und keine weiss von der anderen.',
        text: 'Was jemand erreichen möchte und wer dabei hilft, steht zuoberst. So arbeitet niemand am anderen vorbei.',
        points: [
          'Jobcoach, Betreuung und Freiwillige auf einen Blick',
          'Sie sehen nur, was Sie für Ihre Aufgabe brauchen',
        ],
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
        points: ['Freie Betten und Gründe stehen nebeneinander', 'Der Grund bleibt gespeichert'],
        try: 'Wählen Sie eine Person aus.',
      },
      {
        as: 'klient',
        path: '/portal/report',
        spot: 'report',
        task: 'Erfahren, was kaputt ist',
        lost: 'Der Schaden, von dem alle dachten, er sei gemeldet.',
        text: 'So kommt eine Reparatur zu Ihnen: Selam meldet sie selbst, jederzeit, auch in anderen Sprachen.',
        points: [
          'Selam muss nicht wissen, welche Stelle zuständig ist',
          'Selam sieht, wie es weitergeht, und muss nicht anrufen',
        ],
      },
      {
        as: 'liegenschaften',
        path: '/maintenance',
        spot: 'repairs',
        task: 'Reparaturen zu Ende bringen',
        lost: 'Die kleine Reparatur, nach der niemand mehr fragt.',
        text: 'Alle Reparaturen auf einen Blick. Öffnen Sie eine, und der Auftrag an die Firma ist schon geschrieben, mit Adresse und Schaden. Sie senden ihn nur noch ab.',
        points: [
          'Was zu lange liegt, rückt auf Ihrer Startseite nach oben',
          'Wer gemeldet hat, sieht den Stand',
          'Der Name der Person steht nicht im Auftrag',
        ],
        try: 'Öffnen Sie eine Reparatur.',
      },
      {
        as: 'liegenschaften',
        path: '/inspections',
        spot: 'inspections',
        task: 'Auszüge sauber abschliessen',
        lost: 'Die Abnahme, an die nach dem Auszug niemand denkt.',
        text: 'Zieht jemand aus, steht die Abnahme von selbst auf dieser Liste. So geht keine Wohnung vergessen.',
        points: [
          'Datum wählen, Person bestimmen, fertig',
          'Das Protokoll entsteht vor Ort auf dem Handy',
        ],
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
        points: [
          'Der Grund für jeden Vorschlag steht dabei',
          'Sie entscheiden, wen Sie zusammenbringen',
        ],
      },
      {
        as: 'klient',
        path: '/portal/tandem',
        spot: 'pair',
        task: 'Für einen guten Start sorgen',
        lost: 'Das erste Treffen, das nie abgemacht wird.',
        text: 'Erst wenn beide Ja sagen, lernen sie sich kennen. Selam sieht dann das nächste Treffen und kann direkt schreiben.',
        points: [
          'Niemand muss die eigene Telefonnummer geben',
          'Ein gemeinsames Ziel steht über den Treffen',
        ],
      },
      {
        as: 'freiwilligenarbeit',
        path: '/opportunities/applications',
        spot: 'applications',
        task: 'Interessierten antworten',
        lost: 'Jemand wollte mitmachen und hat nie etwas gehört.',
        text: 'Wer sich selbst engagieren möchte, meldet sich mit einem Tipp. Ihre Antwort ist schon geschrieben, und Sie übernehmen die Anfrage beim Senden.',
        points: [
          'Wartet jemand zu lange, rückt die Anfrage nach oben',
          'Das ganze Team sieht, wer sich kümmert',
        ],
      },
      {
        as: 'freiwilligenarbeit',
        path: '/events',
        spot: 'events',
        task: 'Zu Anlässen einladen',
        lost: 'Zusagen auf einer Liste am schwarzen Brett.',
        text: 'Sie laden einmal ein, und hier steht, wer zugesagt hat.',
        points: [
          'Die Leute sehen den Anlass in ihrem Portal',
          'Sie wissen vorher, wie viele kommen',
        ],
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
        points: ['Sie sehen nur, was Sie für den Besuch brauchen', 'Alles geht am Handy'],
      },
      {
        as: 'inspektion',
        path: '/inspections/sim-insp-sim-unit-SIM-ZH-A01-1',
        spot: 'results',
        task: 'Vor Ort prüfen und festhalten',
        lost: 'Notizen auf Papier, die Sie am Abend abtippen.',
        text: 'So sieht eine fertige Kontrolle aus. Sie beantworten die Fragen in der Wohnung am Handy. Abtippen müssen Sie nichts mehr.',
        points: [
          'Raum für Raum, eine Frage nach der anderen',
          'Aus einem Mangel wird direkt eine Reparatur',
        ],
      },
      {
        as: 'klient',
        path: '/portal',
        spot: 'home',
        task: 'Niemanden überraschen',
        lost: 'Eine Kontrolle, von der in der Wohnung niemand wusste.',
        text: 'Die Menschen in der Wohnung sehen einen geplanten Besuch hier im Portal, mit Datum, Zeit und Grund.',
        points: ['Auch in anderen Sprachen', 'So ist jemand da, wenn Sie klingeln'],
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
        points: ['Ort, Tag und Zeit stehen zuoberst', 'Beide sehen dasselbe'],
        try: 'Sagen Sie das nächste Treffen zu.',
      },
      {
        as: 'tandem',
        path: '/freiwillig/tandem/sim-tandem-persona',
        spot: 'chat',
        task: 'In Kontakt bleiben',
        lost: 'Nachrichten zwischen allen anderen auf dem privaten Handy.',
        text: 'Hier schreiben Sie sich. Ihre private Telefonnummer brauchen Sie dafür nicht herzugeben.',
        points: ['Selam liest es im eigenen Portal'],
        try: 'Schreiben Sie Selam einen Satz.',
      },
      {
        as: 'klient',
        path: '/portal/tandem',
        spot: 'pair',
        task: 'Dasselbe Ziel verfolgen',
        lost: 'Was Sie zusammen üben wollten.',
        text: 'So sieht es Selam: dasselbe Treffen, dasselbe Ziel, dieselben Nachrichten.',
        points: ['Auch in anderen Sprachen', 'Selam kann ein Treffen ebenso verschieben'],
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
        points: [
          'Der Grund steht dabei: was wartet, und seit wann',
          'Wo es geht, ist der nächste Schritt schon vorbereitet',
        ],
      },
      {
        as: 'admin',
        path: '/analytics',
        spot: 'figures',
        task: 'Zahlen berichten',
        lost: 'Zahlen, die jemand am Monatsende zusammensucht.',
        text: 'Belegung, Gespräche, Konflikte: Diese Zahlen entstehen aus der täglichen Arbeit. Niemand muss dafür eine Liste führen.',
        points: [
          'Nur Summen und Anteile, keine Namen',
          'Gesundheit und Ausweise werden nie gezählt',
        ],
      },
      {
        as: 'admin',
        path: '/manage/people',
        spot: 'team',
        task: 'Zuständigkeiten klären',
        lost: 'Wer was sehen darf, und wer noch Zugang hat.',
        text: 'Sie legen fest, wer was sieht. Ein Jobcoach zum Beispiel sieht Arbeit und Ausbildung, aber keine Wohnungsverwaltung.',
        points: [
          'Neue Leute laden Sie per E-Mail ein',
          'Verlässt jemand das Team, beenden Sie den Zugang hier',
        ],
      },
      {
        as: 'admin',
        path: '/residents/access',
        spot: 'access',
        task: 'Alle an Bord holen',
        lost: 'Der neue Zugang, den niemand einrichtet.',
        text: 'Ihre bestehende Liste laden Sie als Datei. Danach bekommt jede Person ihren Zugang mit einem Klick: als E-Mail, oder als Blatt mit einem Code zum Scannen.',
        points: [
          'Eine E-Mail-Adresse braucht es nicht',
          'Das Blatt ist in der Sprache der Person geschrieben',
          'Wer sich schon selbst angemeldet hat, behält alles',
        ],
        try: 'Bereiten Sie ein Blatt vor.',
      },
      {
        as: 'klient',
        path: '/portal',
        spot: 'home',
        task: 'Nahe bei den Menschen bleiben',
        lost: 'Wie es ist, auf eine Antwort zu warten.',
        text: 'Das sehen die Menschen, um die es geht: ihre Ziele, ihre Termine und wer ihnen hilft.',
        points: [
          'In mehreren Sprachen, für das Handy gemacht',
          'Dieselben Angaben wie im Team, nichts doppelt',
        ],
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
        points: ['Selam wählt die Ziele selbst', 'Termine und Neues stehen gleich darunter'],
      },
      {
        as: 'klient',
        path: '/portal/opportunities',
        spot: 'board',
        task: 'Arbeit finden',
        text: 'Zuoberst steht, was zu Selam passt, mit dem Grund. Ein Tipp genügt, um sich zu melden oder Ja zu sagen.',
        points: ['Was Selam selbst findet, geht hier ans Team', 'Nein sagen ist in Ordnung'],
        try: 'Melden Sie sich für einen Platz.',
      },
      {
        as: 'klient',
        path: '/portal/arbeit',
        spot: 'readiness',
        task: 'Sich auf die Arbeit vorbereiten',
        text: 'Lebenslauf, Vorstellungsgespräch und was bei der Arbeit wichtig ist, Schritt für Schritt. Selam übt die Fragen, die fast immer kommen, in aller Ruhe.',
        points: [
          'Das Team schaut den Lebenslauf auf Wunsch an',
          'Bewerben geht auch, wenn noch etwas offen ist',
        ],
        try: 'Üben Sie eine Frage aus dem Gespräch.',
      },
      {
        as: 'klient',
        path: '/portal/messages',
        spot: 'messages',
        task: 'Fragen stellen',
        text: 'Fragen gehen direkt an die richtige Person. Selam muss nicht wissen, welche Stelle zuständig ist.',
        points: ['Nachrichten vom Team kommen auch in Selams Sprache'],
      },
      {
        as: 'klient',
        path: '/portal/unterlagen',
        spot: 'language',
        task: 'Alles verstehen',
        text: 'Das Portal gibt es in mehreren Sprachen. Probieren Sie es aus: Hier wechseln Sie die Sprache.',
        points: ['Auch Arabisch, von rechts nach links'],
        try: 'Wechseln Sie die Sprache.',
      },
      {
        as: 'jobcoach',
        path: '/',
        spot: 'next',
        task: 'Eine Antwort bekommen',
        text: 'Jetzt die andere Seite. Meldet sich jemand für einen Platz, landet es hier beim Jobcoach, und die Antwort ist schon geschrieben.',
        points: [
          'Wer am längsten wartet, steht zuoberst',
          'Senden genügt, und Selam weiss Bescheid',
        ],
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
