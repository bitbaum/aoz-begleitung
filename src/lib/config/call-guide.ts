/**
 * What the seller says on the phone, and what a customer gets and sees in
 * which order. The guide's rules (short enough to speak, no dead end) are
 * `@bitbaum/adminkit/growth`; the words are here, and true of the product
 * today: no customer, no result and no price is claimed.
 *
 * The legal lines are the UWG's (SR 241, Art. 3 Abs. 1 lit. u and v).
 */
import {
  CADENCE,
  type CallGuide,
  type CallOutcome,
  type GrowthWords,
  type MailDraft,
  type PathStep,
} from '@bitbaum/adminkit/growth'
import { BRAND } from './brand'
import { letter, type DraftValues } from './growth'

const clients = BRAND.clientTermPlural

export function callGuide(caller: string, person?: string): CallGuide {
  const hello = `Guten Tag, hier ist ${caller}.`
  const topic = 'ein Programm für Organisationen, die Menschen unterbringen und begleiten'
  return {
    goal: 'Die Person sagt Ja zu etwas Kleinem: Sie probiert die Demo aus, oder Sie schauen sie zwanzig Minuten zusammen an. Verkauft wird heute nichts.',
    before: [
      'Schlagen Sie die Nummer im Telefonverzeichnis nach. Steht dort ein Stern oder gibt es keinen Eintrag, sind Werbeanrufe verboten: dann schreiben statt anrufen (UWG Art. 3 Abs. 1 lit. u).',
      'Rufen Sie mit einer Nummer an, die angezeigt wird und selbst im Telefonverzeichnis steht (lit. v).',
      'Öffnen Sie die Demo nebenbei. Dann können Sie beschreiben, was die Person sehen wird.',
    ],
    steps: [
      {
        id: 'person',
        title: 'Die richtige Person',
        say: person
          ? `${hello} Könnte ich bitte mit ${person} sprechen?`
          : `${hello} Wer leitet bei Ihnen das Wohnen und die Begleitung?`,
        listen: 'Name und Funktion. Beides kommt am Schluss in die Notiz.',
        answers: [
          { they: 'Das bin ich', you: 'Sehr gut, dann bin ich bei Ihnen richtig.' },
          { they: 'Ich verbinde Sie', you: 'Vielen Dank. Wie heisst die Person, bitte?' },
          {
            they: 'Worum geht es?',
            you: `Um ${topic}. Ich möchte zuerst hören, wie Sie das heute machen.`,
          },
          {
            they: 'Die Person ist nicht da',
            you: 'Wann erreiche ich sie am besten? Und wie heisst sie, bitte?',
            outcome: 'later',
          },
          {
            they: 'Schreiben Sie uns',
            you: 'Gerne. An welche Adresse, und wer liest sie?',
            outcome: 'info',
          },
        ],
      },
      {
        id: 'time',
        title: 'Zwei Minuten',
        say: `Ich habe ${topic} gebaut. Haben Sie zwei Minuten, oder passt es ein anderes Mal besser?`,
        answers: [
          { they: 'Ja, kurz', you: 'Danke. Ich habe eigentlich nur eine Frage.' },
          {
            they: 'Gerade nicht',
            you: 'Kein Problem. Wann passt es Ihnen besser?',
            outcome: 'later',
          },
          {
            they: 'Kein Interesse',
            you: 'Alles klar, danke für die offene Antwort. Einen schönen Tag.',
            outcome: 'no',
          },
        ],
      },
      {
        id: 'question',
        title: 'Ihr Alltag',
        say: 'Wenn morgen ein Bett frei wird oder etwas kaputtgeht: Wie erfährt Ihr Team davon, und wer weiss, bis wann es erledigt ist?',
        listen:
          'Zettel, Excel, E-Mail, Telefon: Was dabei verloren geht. Schreiben Sie die eigenen Worte der Person auf.',
        answers: [
          {
            they: 'Mit Excel und E-Mail',
            you: 'Was geht dabei am ehesten unter? Können Sie mir ein Beispiel erzählen?',
          },
          {
            they: 'Wir haben ein Programm',
            you: 'Was macht es gut, und wofür brauchen Sie trotzdem noch eine Liste daneben?',
          },
          { they: 'Das läuft gut', you: 'Das freut mich. Was machen Sie, dass es gut läuft?' },
        ],
      },
      {
        id: 'clients',
        title: `Die ${clients}`,
        say: `Und wie melden sich Ihre ${clients}, wenn sie etwas brauchen und kaum Deutsch sprechen?`,
        listen: 'Wer übersetzt, und wie viel Zeit das kostet.',
        answers: [
          {
            they: 'Sie rufen an oder kommen vorbei',
            you: 'Verstehe. Darf ich kurz sagen, was ich gebaut habe?',
          },
          {
            they: 'Das ist schwierig',
            you: 'Genau dafür ist die zweite Seite des Programms da. Darf ich sie kurz beschreiben?',
          },
          {
            they: 'Wir brauchen nichts',
            you: 'Danke, dann will ich Sie nicht aufhalten. Einen schönen Tag.',
            outcome: 'no',
          },
        ],
      },
      {
        id: 'pitch',
        title: 'Was es ist',
        say: `Ihr Team sieht am Morgen, was auf es wartet. Ihre ${clients} melden, fragen und planen in ihrer Sprache, auf dem Handy. Beide sehen denselben Stand.`,
        answers: [
          { they: 'Das klingt gut', you: 'Dann schlage ich etwas ganz Kleines vor.' },
          {
            they: 'Was kostet das?',
            you: 'Ausprobieren kostet nichts. Ein Pilot ist klein und bezahlt: ein Standort, ein Team, ein festes Enddatum. Den Betrag nenne ich Ihnen, wenn wir wissen, was dazugehört.',
          },
          {
            they: 'Bringt das etwas?',
            you: 'Versprechen kann ich Ihnen nichts. Darum halten wir vor einem Pilot fest, wie es heute ist, und vergleichen danach jeden Monat.',
          },
        ],
      },
      {
        id: 'next',
        title: 'Der nächste kleine Schritt',
        say: 'Ich schicke Ihnen den Zugang zur Demo. Sie wählen Ihre Rolle und sehen es sich an, ohne Konto. Wollen wir es danach zwanzig Minuten zusammen anschauen, diese oder nächste Woche?',
        listen: 'Tag, Uhrzeit und E-Mail-Adresse. Lesen Sie die Adresse laut vor.',
        answers: [
          {
            they: 'Ja, gern',
            you: 'Sehr gut. Welcher Tag passt Ihnen, und an welche Adresse schicke ich den Zugang?',
            outcome: 'meeting',
          },
          {
            they: 'Schicken Sie den Zugang',
            you: 'Mache ich gleich nach dem Gespräch. An welche Adresse?',
            outcome: 'info',
          },
          {
            they: 'Das entscheidet jemand anderes',
            you: 'Verstehe. Wer entscheidet denn, und darf ich mich auf Sie beziehen?',
            outcome: 'referral',
          },
          {
            they: 'Eher nicht',
            you: 'Danke für die ehrliche Antwort. Darf ich noch fragen, was fehlt?',
            outcome: 'no',
          },
        ],
      },
    ],
    objections: [
      {
        they: 'Wir haben schon ein System.',
        you: 'Gut. Dann ist die Frage, was daneben noch in Listen und E-Mails steht. Das sehen Sie in der Demo in ein paar Minuten.',
      },
      {
        they: 'Was ist mit dem Datenschutz?',
        you: 'In der Demo sind alle Personen erfunden. Bevor echte Angaben hineinkommen, prüft es Ihre Datenschutzstelle. Religion, Politik und Diagnosen haben gar kein Feld.',
      },
      {
        they: 'Wo liegen die Daten?',
        you: 'Heute in Deutschland. Das Programm läuft auf jedem eigenen Server, auch in der Schweiz. Das klären wir vor einem Pilot.',
      },
      {
        they: 'Entscheidet da ein Computer über Menschen?',
        you: 'Nein. Beim Zuteilen zeigt eine offene Formel, was dafür und was dagegen spricht. Entscheiden tut immer ein Mensch, und es steht im Protokoll.',
      },
      {
        they: 'Wer benutzt das schon?',
        you: 'Noch niemand im Alltag. Sie wären bei den ersten und könnten mitbestimmen, was gebaut wird.',
      },
      {
        they: 'Wir haben keine Zeit für so etwas.',
        you: 'Verstehe. Die Demo braucht keine Einrichtung und kein Konto. Ein paar Minuten genügen, um zu sehen, ob es sich lohnt.',
      },
      {
        they: 'Rufen Sie nicht mehr an.',
        you: 'Selbstverständlich. Ich notiere es jetzt. Entschuldigen Sie die Störung, und einen schönen Tag.',
      },
    ],
    never: [
      'Kundschaft, Ergebnisse oder Einsparungen nennen: Es gibt noch keine.',
      'Einen Betrag nennen, bevor klar ist, was zum Pilot gehört.',
    ],
    voicemail: `${hello} Es geht um ${topic}. Ich versuche es in den nächsten Tagen noch einmal. Einen schönen Tag.`,
  }
}

/** This back office says Sie. */
export const GUIDE_WORDS: Partial<GrowthWords> = {
  before: 'Bevor Sie anrufen',
  youSay: 'Sie sagen',
  theySay: 'Was sagt die Person?',
  objections: 'Wenn die Person etwas anderes sagt',
  who: { you: 'Sie', them: 'Kundschaft', auto: 'Automatisch' },
  listen: 'Achten Sie auf',
  agreed: 'Was haben Sie abgemacht?',
}

/** After these a mail was promised on the phone. */
const MAIL_AFTER: readonly CallOutcome[] = ['meeting', 'interested', 'info', 'referral']

/** The mail promised on the last call, or null when none is owed. A meeting's day is a slot, so it cannot go out open. */
export function promisedLetter(
  state: {
    calls: readonly { at: string; outcome?: string }[]
    touches: readonly { at: string }[]
    stage: string
  },
  values: DraftValues,
): MailDraft | null {
  const call = state.calls.at(-1)
  const outcome = MAIL_AFTER.find((one) => one === call?.outcome)
  if (!call || !outcome || state.stage === 'closed') return null
  if (state.touches.some((touch) => touch.at > call.at)) return null
  const door = `${values.site}\nPasswort: ${values.password ?? '{password}'}`
  const thanks =
    outcome === 'meeting'
      ? 'Danke für das Gespräch. Wir sehen uns am {termin}, zwanzig Minuten genügen. Bis dahin können Sie die Demo schon ansehen:'
      : outcome === 'referral'
        ? 'Ich habe mit Ihrem Team telefoniert und Ihren Namen bekommen. Ich habe ein Programm für Organisationen gebaut, die Menschen unterbringen und begleiten. So sieht es aus:'
        : 'Danke für das Gespräch. Hier ist der Zugang zur Demo, den ich Ihnen versprochen habe:'
  return {
    subject: outcome === 'meeting' ? 'Unser Termin und die Demo' : 'Der Zugang zur Demo',
    body: `Guten Tag${values.name && outcome !== 'referral' ? ` ${values.name}` : ''}

${thanks}

${door}

Sie brauchen kein Konto. Wählen Sie Ihre Rolle, zum Beispiel Jobcoach. Alle Personen darin sind erfunden.

Freundliche Grüsse
${values.sender}`,
  }
}

/** Everything a customer gets and sees, in order. The mails are the real letters. */
export function customerPath(values: DraftValues): PathStep[] {
  const mail = (step: number) => letter(step, values)
  const demo = { label: 'Demo öffnen', href: values.site }
  return [
    {
      id: 'mail-1',
      who: 'you',
      when: 'Tag 0',
      title: 'Sie schreiben die erste E-Mail',
      mail: mail(0),
    },
    {
      id: 'demo',
      who: 'them',
      when: 'Wenn sie den Link öffnen',
      title: 'Die Person gibt das Passwort ein und wählt eine Rolle',
      text: `Ohne Konto. Oben wechselt sie jederzeit zwischen Team und ${clients}. Am Ende des Rundgangs sagt sie, ob es im Alltag helfen würde. Die Antwort steht auf dieser Seite.`,
      link: demo,
    },
    {
      id: 'call',
      who: 'you',
      when: 'Statt der E-Mail oder danach',
      title: 'Sie rufen an und schicken danach den Zugang',
      text: 'Der Leitfaden steht bei jeder Organisation unter «Anrufen». Nach dem Anruf liegt die versprochene E-Mail bereit.',
    },
    ...CADENCE.slice(1).map((day, index): PathStep => ({
      id: `mail-${index + 2}`,
      who: 'you',
      when: `Tag ${day}, nur ohne Antwort`,
      title: index === CADENCE.length - 2 ? 'Sie verabschieden sich' : 'Sie schreiben noch einmal',
      mail: mail(index + 1),
    })),
    {
      id: 'meeting',
      who: 'you',
      when: 'Im Gespräch',
      title: 'Sie zeigen die Präsentation, für diese Organisation zusammengestellt',
      text: 'Den Link erstellen Sie bei der Organisation mit «Persönliche Präsentation erstellen».',
    },
    {
      id: 'pilot',
      who: 'them',
      when: 'Wenn sie es prüfen wollen',
      title: 'Ein Pilot: ein Standort, ein Team, ein festes Enddatum',
      text: 'Vorher halten Sie zusammen fest, wie es heute ist, und die Datenschutzstelle prüft. Danach entscheidet die Organisation: weiterführen, anpassen oder aufhören.',
    },
  ]
}
