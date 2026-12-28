/**
 * The presentations: one per audience, as data.
 *
 * Each is a page somebody opens through a personal link (`/praesentation/<id>`,
 * issued in the back office). It is a page and not slides because most people
 * open it on a phone; on a wide screen every section fills the window, so the
 * same page is what stands behind a speaker, and it prints to a PDF.
 *
 * RULES
 *  - A sentence here is true of the product today. A goal is called a goal, and
 *    what is not ready is said (AI providers, for example).
 *  - Whatever the code knows is drawn from the code (`show`): roles, modules,
 *    languages, targets, processors. Typed twice, it would drift.
 *  - No numbers about people and no quotes. There are none we may use.
 */
import { BRAND } from './brand'

export type PresentationId = 'leitung' | 'team' | 'datenschutz' | 'organisation' | 'investoren'

/** A part drawn from the product itself. */
export type PresentationShow =
  'product' | 'desks' | 'modules' | 'languages' | 'targets' | 'processors' | 'operators'

export interface PresentationSection {
  id: string
  title: string
  text?: string
  points?: readonly { title: string; text: string }[]
  show?: PresentationShow
}

export interface Presentation {
  id: PresentationId
  /** Name in the back office. */
  name: string
  /** One line for whoever picks it. */
  audience: string
  /** The seller's own: never shown to the customer, in the demo or as an administrator. */
  internal?: true
  title: string
  lead: string
  sections: readonly PresentationSection[]
}

const clients = BRAND.clientTermPlural

export const PRESENTATIONS: readonly Presentation[] = [
  {
    id: 'leitung',
    name: 'Für die Leitung',
    audience: 'Wer über einen Einsatz entscheidet.',
    title: 'Weniger Konflikte im Zusammenleben, mehr Zeit für Menschen',
    lead: `Unterbringung, Alltag und Integration an einem Ort: für das Team im Büro und unterwegs, und als App für die ${clients}.`,
    sections: [
      {
        id: 'problem',
        title: 'Vieles entscheidet sich daran, wer mit wem wohnt',
        text: 'Und vieles geht unterwegs verloren: im Telefon, im Postfach, in der Tabelle einer Person, die heute frei hat.',
        points: [
          {
            title: 'Zuteilen unter Zeitdruck',
            text: 'Ein Bett ist frei, eine Person braucht eines. Ob es passt, merkt man später.',
          },
          {
            title: 'Meldungen ohne Weg',
            text: 'Ein Schaden, ein Streit, eine Frage: Wer kümmert sich, und bis wann?',
          },
          {
            title: 'Fristen im Kopf',
            text: 'Versicherung, Bewilligung, Kontrolle. Verpasst wird, woran niemand erinnert.',
          },
        ],
      },
      {
        id: 'product',
        title: 'Zwei Ansichten, ein Stand der Dinge',
        text: `Das Team sieht, was heute zu tun ist. Die ${clients} sehen ihr Zuhause, ihre Termine und ihre Kontaktperson, in ihrer Sprache.`,
        show: 'product',
      },
      {
        id: 'matching',
        title: 'Beim Zuteilen hilft eine offengelegte Formel',
        text: 'Sie zeigt, wo Gewohnheiten zusammenpassen und wo nicht, und sagt warum. Entscheiden tut immer ein Mensch.',
        points: [
          {
            title: 'Nachvollziehbar',
            text: 'Jeder Wert lässt sich aufklappen: was dafür spricht, was dagegen.',
          },
          {
            title: 'Ohne heikle Merkmale',
            text: 'Religion, Politik und Diagnosen werden nicht erfasst und zählen deshalb auch nicht.',
          },
          {
            title: 'Festgehalten',
            text: 'Wer entschieden hat und weshalb, steht im Protokoll.',
          },
        ],
      },
      {
        id: 'targets',
        title: 'Ein Pilot muss sich messen lassen',
        text: 'Das sind Ziele, keine Ergebnisse. Vor dem Start halten Sie fest, wie es heute ist. Danach zeigt das Produkt jeden Monat den Vergleich.',
        show: 'targets',
      },
      {
        id: 'start',
        title: 'So könnte ein Pilot aussehen',
        points: [
          { title: 'Klein und bezahlt', text: 'Ein Standort, ein Team, ein festes Enddatum.' },
          {
            title: 'Vorher messen',
            text: 'Konflikte, Umzüge und Mediationsstunden aus den letzten Monaten.',
          },
          {
            title: 'Vorher abmachen',
            text: 'Was als Erfolg gilt und wer am Ende entscheidet, steht vor dem ersten Tag fest.',
          },
          {
            title: 'Datenschutz klären',
            text: 'Ihre Datenschutzstelle prüft, bevor echte Angaben hineinkommen.',
          },
          {
            title: 'Beginnen',
            text: `Das Team bekommt persönliche Links, danach die ${clients}. Es gibt nichts zu installieren.`,
          },
          {
            title: 'Am Ende entscheiden',
            text: 'Weiterführen, anpassen oder aufhören. Personen, Zuteilungen und Vorfälle lassen sich exportieren.',
          },
        ],
      },
    ],
  },
  {
    id: 'team',
    name: 'Für das Team',
    audience: 'Fachpersonen, die damit arbeiten werden.',
    title: 'Am Morgen wissen, was heute wichtig ist',
    lead: 'Jede Rolle hat ihre eigene Startseite. Sie zeigt, wer auf Sie wartet, und führt mit einem Klick dorthin.',
    sections: [
      {
        id: 'desks',
        title: 'Ihre Rolle, Ihre Startseite',
        text: 'Sie sehen, was Sie für Ihre Arbeit brauchen. Was Sie nichts angeht, sehen Sie nicht.',
        show: 'desks',
      },
      {
        id: 'day',
        title: 'Was sich im Alltag ändert',
        points: [
          {
            title: 'Nachrichten an einem Ort',
            text: `${clients} schreiben im Portal. Das Team antwortet gemeinsam, nicht jede Person auf dem eigenen Telefon.`,
          },
          {
            title: 'Vorfälle mit einem nächsten Schritt',
            text: 'Vom Gespräch bis zur Vereinbarung ist klar, wo ein Konflikt steht.',
          },
          {
            title: 'Fristen, die sich melden',
            text: 'Was abläuft, erscheint rechtzeitig auf Ihrer Startseite.',
          },
          {
            title: 'Schreiben mit Hilfe',
            text: 'Die KI entwirft, Sie prüfen. Nichts geht ohne Sie hinaus.',
          },
        ],
      },
      {
        id: 'clients',
        title: `Das sehen die ${clients}`,
        text: 'Eine App auf dem Telefon: wo ich wohne, wer für mich da ist, was heute ansteht.',
        show: 'product',
      },
      {
        id: 'not',
        title: 'Was das Produkt nicht tut',
        points: [
          {
            title: 'Es beurteilt niemanden',
            text: 'Es gibt keine Noten für Personen. Verglichen wird nur, ob Gewohnheiten in einer Wohnung zusammenpassen.',
          },
          {
            title: 'Es überwacht Sie nicht',
            text: 'Das Protokoll hält Änderungen an Akten fest, nicht Ihre Arbeitszeit.',
          },
          {
            title: 'Es entscheidet nicht',
            text: 'Vorschläge sind Vorschläge. Sie können jederzeit anders entscheiden.',
          },
        ],
      },
    ],
  },
  {
    id: 'datenschutz',
    name: 'Datenschutz & IT',
    audience: 'Datenschutzstelle, Informatik, Rechtsdienst.',
    title: 'Welche Daten, wo, und wer sie sieht',
    lead: 'Der heutige Stand, auch dort, wo vor einem regulären Einsatz noch etwas zu klären ist.',
    sections: [
      {
        id: 'data',
        title: 'Nur, was für die Arbeit nötig ist',
        points: [
          {
            title: 'Nicht erfasst',
            text: 'Religion, politische Haltung, Diagnosen und Einzelheiten aus Asylverfahren haben kein Feld.',
          },
          {
            title: 'Von der Person selbst',
            text: `Versicherung, Ärzt*innen und Bewilligung erfassen ${clients} selbst. Sie fliessen nie in Zuteilung, Statistik oder Export.`,
          },
          {
            title: 'Umfragen ohne Namen',
            text: 'Es wird nicht gespeichert, wer was geantwortet hat.',
          },
        ],
      },
      {
        id: 'access',
        title: 'Wer was sieht, steht an einer Stelle',
        text: 'Jede Seite und jede Schnittstelle fragt dieselbe Regel. Sie lässt sich zudem auf einzelne Wohnungen einschränken.',
        show: 'desks',
      },
      {
        id: 'security',
        title: 'Anmeldung und Protokoll',
        points: [
          {
            title: 'Anmeldung',
            text: 'Passwort, Passkey und auf Wunsch ein zweiter Faktor. Ein gesperrtes Konto verliert den Zugang sofort.',
          },
          {
            title: 'Protokoll',
            text: 'Änderungen an Personen, Wohnungen und Zuteilungen sind mit Zeitpunkt und Name festgehalten.',
          },
          {
            title: 'Beschwerden',
            text: 'Sie gehen an die Leitung und nicht an das Team, das sie betreffen.',
          },
        ],
      },
      {
        id: 'processors',
        title: 'Wer Daten bearbeitet',
        text: 'Heute, vollständig. Die KI-Hilfen laufen über Testzugänge ohne Vertrag. Vor einem regulären Einsatz werden sie abgeschaltet oder durch einen Anbieter mit Vertrag ersetzt.',
        show: 'processors',
      },
      {
        id: 'open',
        title: 'Vor dem Start gemeinsam zu klären',
        points: [
          {
            title: 'Hosting',
            text: 'Heute in Deutschland. Das Produkt läuft auf jedem eigenen Server, auch in der Schweiz.',
          },
          { title: 'KI', text: 'Aus, oder ein Anbieter mit Vertrag über die Datenbearbeitung.' },
          { title: 'Fristen', text: 'Wie lange Akten nach einem Austritt bleiben.' },
          { title: 'Vertrag', text: 'Auftragsbearbeitung und Zuständigkeiten.' },
        ],
      },
    ],
  },
  {
    id: 'organisation',
    name: 'Für andere Organisationen',
    audience: 'Gemeinden, Kantone, Stiftungen, Wohnträger.',
    internal: true,
    title: 'Ihr Name, Ihre Farben, Ihre Module',
    lead: 'Dasselbe Produkt für jede Organisation, die Menschen unterbringt und begleitet.',
    sections: [
      {
        id: 'operators',
        title: 'Eine Datei macht es zu Ihrem',
        text: 'Name, Logo, Farben, Anrede und Kontakte stehen an einer Stelle. Das sind drei Beispiele aus demselben Code.',
        show: 'operators',
      },
      {
        id: 'modules',
        title: 'Nehmen Sie, was Sie brauchen',
        text: 'Personen, Wohnungen, Zuteilung, Reparaturen, Nachrichten, Vorfälle und Hausregeln gehören immer dazu. Alles andere lässt sich weglassen und ist dann ganz weg.',
        show: 'modules',
      },
      {
        id: 'languages',
        title: `In der Sprache der ${clients}`,
        text: 'Das Portal gibt es vollständig in diesen Sprachen, auch von rechts nach links.',
        show: 'languages',
      },
      {
        id: 'product',
        title: 'So sieht es aus',
        show: 'product',
      },
      {
        id: 'start',
        title: 'Der Weg zu Ihrer Installation',
        points: [
          { title: 'Anpassen', text: 'Name, Farben, Module und Ihre Wörter.' },
          { title: 'Ausprobieren', text: 'Mit erfundenen Personen, bevor echte Angaben kommen.' },
          {
            title: 'Übernehmen',
            text: 'Ihre bestehende Liste laden, dann allen den Zugang geben.',
          },
          { title: 'Eigene Datenbank', text: 'Jede Organisation hat ihre eigene Installation.' },
        ],
      },
    ],
  },
  {
    id: 'investoren',
    name: 'Für Investoren',
    audience: 'Wer das Produkt finanziell unterstützen könnte.',
    internal: true,
    title: 'Das Betriebssystem für begleitetes Wohnen',
    lead: 'Organisationen, die Menschen unterbringen und begleiten, führen alles an einem Ort: Wohnen, Alltag, Arbeit und Integration.',
    sections: [
      {
        id: 'problem',
        title: 'Wohnen und Begleiten laufen heute getrennt',
        text: 'Wer eine Wohnung zuteilt, eine Stelle vermittelt oder einen Streit schlichtet, arbeitet oft in einer eigenen Liste. Die betroffene Person sieht davon nichts und erzählt alles mehrmals.',
      },
      {
        id: 'product',
        title: 'Das Produkt gibt es schon',
        text: `Eine Ansicht für das Team, eine App für die ${clients}. Was einmal erfasst ist, muss niemand ein zweites Mal sagen.`,
        show: 'product',
      },
      {
        id: 'different',
        title: 'Was es anders macht',
        points: [
          {
            title: 'Beide Seiten',
            text: 'Der Jobcoach sagt Ja zu einer neuen Stelle. Wer so etwas sucht, bekommt Bescheid, und das Interesse kommt direkt zurück.',
          },
          {
            title: 'Erklärt sich selbst',
            text: 'Zuteilungen folgen einer offenen Formel mit Gründen. Entscheiden tut ein Mensch.',
          },
          {
            title: 'Weniger Daten',
            text: 'Heikle Merkmale haben kein Feld. Das vereinfacht die Prüfung durch den Datenschutz.',
          },
        ],
      },
      {
        id: 'operators',
        title: 'Einmal gebaut, für viele Organisationen',
        text: 'Name, Farben, Wörter und Module stehen an einer Stelle. Drei Beispiele aus demselben Code.',
        show: 'operators',
      },
      {
        id: 'business',
        title: 'So verdient es Geld',
        points: [
          {
            title: 'Bezahlter Pilot',
            text: 'Ein fester Preis für Einrichtung, Schulung, Betrieb und Auswertung.',
          },
          {
            title: 'Monatlicher Betrieb',
            text: 'Nach Zahl der Standorte. Wächst der Einsatz, wächst der Betrag.',
          },
          {
            title: 'Übernahme',
            text: 'Wer es selbst betreiben muss, kauft eine Lizenz mit Quellcode.',
          },
        ],
      },
      {
        id: 'proof',
        title: 'Was noch zu beweisen ist',
        text: 'Es gibt noch keine gemessenen Ergebnisse. Diese Ziele prüft der erste Pilot, mit Werten von vorher und nachher.',
        show: 'targets',
      },
      {
        id: 'next',
        title: 'Der nächste Schritt entscheidet viel',
        points: [
          {
            title: 'Erster Pilot',
            text: 'Ein Standort, der bezahlt, misst und am Ende entscheidet.',
          },
          {
            title: 'Danach übertragen',
            text: 'Dieselbe Einrichtung bei einer zweiten Organisation, ohne neue Entwicklung.',
          },
          {
            title: 'Risiken offen gesagt',
            text: 'Öffentliche Stellen entscheiden langsam, und der Datenschutz muss vor dem Start stehen.',
          },
        ],
      },
    ],
  },
]

export function presentationOf(id: string): Presentation | null {
  return PRESENTATIONS.find((presentation) => presentation.id === id) ?? null
}

/** Everybody but the seller gets the ones written for the customer. */
export function presentationsFor(seller: boolean): readonly Presentation[] {
  return PRESENTATIONS.filter((presentation) => !presentation.internal || seller)
}
