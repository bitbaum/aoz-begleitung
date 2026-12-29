/**
 * Asking people who do the work: the invitation, the guide for the
 * conversation and the thanks afterwards. The rules (their work first, the
 * product after, one reminder at most) are `@bitbaum/adminkit/growth`; the
 * words are here. Names of real people live only in the database.
 *
 * Nothing is hidden from them: the invitation says that the program is meant
 * for their organisation.
 */
import type { InterviewGuide, MailDraft } from '@bitbaum/adminkit/growth'
import { BRAND } from './brand'
import { titleOf } from './desks'

const clients = BRAND.clientTermPlural

/** Du or Sie, as the two of them speak. */
export type Address = 'du' | 'sie'

interface Desk {
  label: string
  /** «auch für …» */
  field: string
  /** The demo persona they try. */
  persona: string
  /** About the last time, not about habits: what happened is true, habits are guessed. */
  day: Record<Address, string>
  /** What they try in the demo: «Versuch bitte, …» */
  task: string
}

const DESKS = {
  sozialarbeit: {
    label: titleOf('SOZIALARBEIT'),
    field: 'die Sozialarbeit',
    persona: 'sozialarbeit',
    day: {
      du: 'Denk an den letzten Fall, den du übernommen hast. Was hast du in der ersten Woche gemacht, und wo steht das heute überall?',
      sie: 'Denken Sie an den letzten Fall, den Sie übernommen haben. Was haben Sie in der ersten Woche gemacht, und wo steht das heute überall?',
    },
    task: 'eine Angabe zu prüfen, die jemand selbst erfasst hat',
  },
  freiwilligenarbeit: {
    label: titleOf('FREIWILLIGENARBEIT'),
    field: 'die Freiwilligenarbeit',
    persona: 'freiwilligenarbeit',
    day: {
      du: 'Denk an die letzten beiden Leute, die du zusammengebracht hast. Wie ging das, von der Anmeldung bis zum ersten Treffen?',
      sie: 'Denken Sie an die letzten beiden Leute, die Sie zusammengebracht haben. Wie ging das, von der Anmeldung bis zum ersten Treffen?',
    },
    task: 'für jemanden einen passenden Einsatz zu finden',
  },
  jobcoach: {
    label: titleOf('JOBCOACH'),
    field: 'das Jobcoaching',
    persona: 'jobcoach',
    day: {
      du: 'Denk an die letzte Person, die du in eine Stelle begleitet hast. Wie ging das, vom ersten Gespräch bis zum ersten Arbeitstag?',
      sie: 'Denken Sie an die letzte Person, die Sie in eine Stelle begleitet haben. Wie ging das, vom ersten Gespräch bis zum ersten Arbeitstag?',
    },
    task: 'jemandem eine passende Stelle vorzuschlagen',
  },
  liegenschaften: {
    label: titleOf('LIEGENSCHAFTEN'),
    field: 'das Wohnen',
    persona: 'liegenschaften',
    day: {
      du: 'Denk an das letzte Bett, das bei euch frei wurde. Was geschah, bis wieder jemand darin wohnte?',
      sie: 'Denken Sie an das letzte Bett, das bei Ihnen frei wurde. Was geschah, bis wieder jemand darin wohnte?',
    },
    task: 'für eine Person ohne Platz ein Zimmer zu finden',
  },
  betreuung: {
    label: BRAND.careTeam,
    field: 'die Betreuung',
    persona: 'betreuung',
    day: {
      du: 'Denk an deinen letzten Arbeitstag. Womit hat er angefangen, und woher wusstest du, was dringend ist?',
      sie: 'Denken Sie an Ihren letzten Arbeitstag. Womit hat er angefangen, und woher wussten Sie, was dringend ist?',
    },
    task: 'eine Meldung aus einer Wohnung zu beantworten',
  },
  leitung: {
    label: 'Leitung',
    field: 'die Leitung',
    persona: 'admin',
    day: {
      du: 'Denk an letzte Woche. Woran hast du gemerkt, was im Team gut läuft und was liegen bleibt?',
      sie: 'Denken Sie an letzte Woche. Woran haben Sie gemerkt, was im Team gut läuft und was liegen bleibt?',
    },
    task: 'herauszufinden, was heute am dringendsten ist',
  },
  technik: {
    label: 'Informatik',
    field: 'die Informatik',
    persona: 'admin',
    day: {
      du: 'Denk an das letzte neue Programm bei euch. Was musste es erfüllen, bevor ihr es zugelassen habt?',
      sie: 'Denken Sie an das letzte neue Programm bei Ihnen. Was musste es erfüllen, bevor Sie es zugelassen haben?',
    },
    task: 'herauszufinden, wer zuletzt etwas geändert hat und wie man die Daten herausbekommt',
  },
  finanzen: {
    label: 'Finanzen',
    field: 'die Finanzen',
    persona: 'admin',
    day: {
      du: 'Denk an das letzte Programm, das ihr angeschafft habt. Wie lief das, vom Wunsch bis zur Rechnung?',
      sie: 'Denken Sie an das letzte Programm, das Sie angeschafft haben. Wie lief das, vom Wunsch bis zur Rechnung?',
    },
    task: 'herauszufinden, ob sich im Wohnen etwas verbessert hat',
  },
} as const satisfies Record<string, Desk>

export type DeskKey = keyof typeof DESKS

export const DESK_OPTIONS = Object.entries(DESKS).map(([value, { label }]) => ({ value, label }))

export const isDesk = (value: unknown): value is DeskKey =>
  typeof value === 'string' && Object.hasOwn(DESKS, value)

export const deskLabel = (desk: DeskKey): string => DESKS[desk].label

export interface ConversationValues {
  /** The first name, or «Frau Muster»: as they are greeted. */
  name: string
  address: Address
  desk: DeskKey
  sender: string
  site: string
  password: string | null
}

/** The demo, open at their own role. */
export const demoFor = (site: string, desk: DeskKey) => `${site}/demo?rolle=${DESKS[desk].persona}`

const greeting = ({ address, name }: ConversationValues) =>
  `${address === 'du' ? 'Hallo' : 'Guten Tag'}${name ? ` ${name}` : ''}`

const farewell = ({ address, sender }: ConversationValues) =>
  `${address === 'du' ? 'Liebe Grüsse' : 'Freundliche Grüsse'}\n${sender}`

/** The invitation (step 0) and the one reminder. No link: the demo is opened together. */
export function invitation(step: number, values: ConversationValues): MailDraft {
  const du = values.address === 'du'
  const { field } = DESKS[values.desk]
  const paragraphs =
    step === 0
      ? [
          `Ich baue ein Programm für Organisationen, die Menschen unterbringen und begleiten, auch für ${field}. Ich möchte es gern bei ${du ? 'euch' : 'Ihnen'} zeigen. Vorher will ich von Leuten hören, die diese Arbeit machen, ob es überhaupt hilft.`,
          du
            ? 'Hättest du zwanzig Minuten für mich? Zuerst erzählst du, wie es heute läuft. Danach probierst du die Demo aus und sagst mir, was nicht stimmt. Du musst nichts vorbereiten, und Kritik hilft mir mehr als Lob.'
            : 'Hätten Sie zwanzig Minuten für mich? Zuerst erzählen Sie, wie es heute läuft. Danach probieren Sie die Demo aus und sagen mir, was nicht stimmt. Sie müssen nichts vorbereiten, und Kritik hilft mir mehr als Lob.',
          du
            ? 'Wann passt es dir in den nächsten zwei Wochen? Ich komme vorbei, oder wir machen es per Video.'
            : 'Wann passt es Ihnen in den nächsten zwei Wochen? Ich komme vorbei, oder wir machen es per Video.',
        ]
      : [
          du
            ? 'Ich frage kurz nach: Hättest du zwanzig Minuten, um mir zu erzählen, wie es bei euch heute läuft, und die Demo auszuprobieren?'
            : 'Ich frage kurz nach: Hätten Sie zwanzig Minuten, um mir zu erzählen, wie es bei Ihnen heute läuft, und die Demo auszuprobieren?',
          'Wenn es gerade nicht passt, ist das völlig in Ordnung. Wen könnte ich sonst fragen?',
        ]
  return {
    subject:
      step > 0
        ? 'Noch einmal wegen der Demo'
        : du
          ? 'Hilfst du mir kurz weiter?'
          : 'Helfen Sie mir kurz weiter?',
    body: [greeting(values), ...paragraphs, farewell(values)].join('\n\n'),
  }
}

/** Owed after a conversation: thanks, what was agreed, and the way in for whoever should see it too. */
export function thanks(values: ConversationValues, agreed?: string): MailDraft {
  const du = values.address === 'du'
  return {
    subject: 'Danke für das Gespräch',
    body: [
      greeting(values),
      du
        ? 'Danke, dass du dir Zeit genommen hast. Das hat mir sehr geholfen.'
        : 'Danke, dass Sie sich Zeit genommen haben. Das hat mir sehr geholfen.',
      ...(agreed ? [`Abgemacht haben wir:\n${agreed}`] : []),
      `Hier ist die Demo noch einmal, auch zum Weitergeben im Team. Alle Personen darin sind erfunden:\n\n${demoFor(values.site, values.desk)}\nPasswort: ${values.password ?? '{password}'}`,
      farewell(values),
    ].join('\n\n'),
  }
}

/** The questions for one person, about twenty minutes. */
export function conversationGuide({
  address,
  desk,
  site,
}: Pick<ConversationValues, 'address' | 'desk' | 'site'>): InterviewGuide {
  const du = address === 'du'
  const { day, task, label } = DESKS[desk]
  return {
    goal: 'Sie wissen, wo heute etwas verloren geht, und haben gesehen, wo die Demo nicht passt.',
    before: [
      'Die Demo im Handy oder Laptop schon einmal öffnen, damit das Passwort eingegeben ist.',
      'Fragen, ob das Gespräch in der Arbeitszeit in Ordnung ist.',
      `Keine Namen von ${clients} notieren, nur worum es ging.`,
    ],
    parts: [
      {
        id: 'day',
        title: 'Der Alltag',
        minutes: 6,
        say: day[address],
        ask: du
          ? ['Was kam danach?', 'Wo hast du das aufgeschrieben?', 'Auf wen musstest du warten?']
          : ['Was kam danach?', 'Wo haben Sie das aufgeschrieben?', 'Auf wen mussten Sie warten?'],
        listen:
          'Programme, Listen, Zettel, E-Mails, Anrufe. Jeder Wechsel ist eine Stelle, an der etwas verloren geht.',
      },
      {
        id: 'lost',
        title: 'Was untergeht',
        minutes: 3,
        say: du
          ? 'Was ist dabei zuletzt untergegangen oder zu spät passiert? Und was hast du dann gemacht?'
          : 'Was ist dabei zuletzt untergegangen oder zu spät passiert? Und was haben Sie dann gemacht?',
        ask: [
          'Wie oft kommt das vor?',
          du ? 'Was habt ihr schon dagegen versucht?' : 'Was haben Sie schon dagegen versucht?',
        ],
        listen: 'Ein echtes Beispiel zählt mehr als «manchmal».',
      },
      {
        id: 'demo',
        title: 'Die Demo',
        minutes: 7,
        say: du
          ? `Das ist die Demo in deiner Rolle, alle Personen sind erfunden. Versuch bitte, ${task}. Sag einfach laut, was du denkst. Ich helfe erst, wenn du feststeckst.`
          : `Das ist die Demo in Ihrer Rolle, alle Personen sind erfunden. Versuchen Sie bitte, ${task}. Sagen Sie einfach laut, was Sie denken. Ich helfe erst, wenn Sie feststecken.`,
        ask: [
          du ? 'Was hast du hier erwartet?' : 'Was haben Sie hier erwartet?',
          du
            ? 'Was stimmt nicht mit deinem Alltag überein?'
            : 'Was stimmt nicht mit Ihrem Alltag überein?',
        ],
        listen: 'Wo die Person zögert oder danebentippt. Nicht erklären, aufschreiben.',
        show: { label: `Demo öffnen: ${label}`, href: demoFor(site, desk) },
      },
      {
        id: 'missing',
        title: 'Was fehlt',
        minutes: 2,
        say: du
          ? 'Was müsste es können, damit du es nächste Woche benutzen würdest?'
          : 'Was müsste es können, damit Sie es nächste Woche benutzen würden?',
        ask: [
          'Was dürfte es auf keinen Fall?',
          du ? 'Was würde es dir ersparen?' : 'Was würde es Ihnen ersparen?',
        ],
      },
      {
        id: 'others',
        title: 'Wer noch',
        minutes: 2,
        say: du
          ? 'Wer bei euch sollte das noch sehen, und darf ich mich auf dich beziehen?'
          : 'Wer bei Ihnen sollte das noch sehen, und darf ich mich auf Sie beziehen?',
        ask: [
          du
            ? 'Wer entscheidet bei euch über solche Programme?'
            : 'Wer entscheidet bei Ihnen über solche Programme?',
          du
            ? 'Darf ich mich melden, wenn ich das geändert habe?'
            : 'Darf ich mich melden, wenn ich das geändert habe?',
        ],
      },
    ],
    never: [
      'Versprechen, was noch nicht gebaut ist.',
      'Einen Preis nennen.',
      'Erklären, warum es so gebaut ist. Zuhören bringt mehr.',
    ],
  }
}
