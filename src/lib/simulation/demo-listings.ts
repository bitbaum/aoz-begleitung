import type { TaskMix } from '@/lib/config/task-mix'
import type {
  ApplicationStageId,
  OpportunityKindId,
  PermitRequirementId,
} from '@/lib/config/opportunities'

/**
 * The invented board behind /demo: enough variety that a job coach has a board
 * to work on and a client has places to choose from.
 *
 * Every organisation is made up and says so in its name. Its contact has an
 * address under `.example`, which no mail ever reaches (RFC 2606), and no phone
 * number, so nobody can disturb a real person. Only the simulated world ever
 * sees these. @see ./demo-board.ts
 */
export interface DemoListing {
  key: string
  kind: OpportunityKindId
  title: string
  description: string
  organisation: string
  location: string
  schedule: string
  hoursPerWeek: number
  seats: number
  germanLevel: string | null
  permitRequirement: PermitRequirementId
  requirementNote?: string
  typicalDay: string
  taskMix: TaskMix
  /** Whose desk it is: the job coach's, or the volunteer coordination's. */
  desk: 'jobcoach' | 'coordinator'
  status?: 'DRAFT'
  startsInDays: number
  /** Where other invented people stand with this place. */
  applicants?: readonly { stage: ApplicationStageId; createdBy: 'STAFF' | 'RESIDENT' }[]
  /** Who answers there, by an invented name. */
  contact?: string
}

export const DEMO_LISTINGS: readonly DemoListing[] = [
  {
    key: 'work',
    contact: 'Frau Lindt',
    kind: 'EMPLOYMENT',
    title: 'Mitarbeit im Quartiercafé',
    description:
      'Sie arbeiten im Service und am Buffet eines kleinen Cafés. Das Team zeigt Ihnen alles in Ruhe.',
    organisation: 'Café Lindenplatz (erfunden)',
    location: 'Zürich, Kreis 4',
    schedule: 'Mo, Mi, Fr 8–12 Uhr',
    hoursPerWeek: 12,
    seats: 1,
    germanLevel: 'A2',
    permitRequirement: 'PERMIT_REQUIRED',
    typicalDay: 'Tische vorbereiten, Gäste bedienen, am Ende gemeinsam aufräumen.',
    taskMix: { CUSTOMER_CONTACT: 'MAIN', FOOD_SERVICE: 'MAIN', CLEANING: 'ALSO' },
    desk: 'jobcoach',
    startsInDays: 14,
    applicants: [{ stage: 'INTERVIEW', createdBy: 'STAFF' }],
  },
  {
    key: 'volunteering',
    contact: 'Frau Brunner',
    kind: 'VOLUNTEERING',
    title: 'Begegnungsnachmittag mitgestalten',
    description:
      'Einmal pro Woche treffen sich Menschen aus dem Quartier zu Kaffee und Spielen. Sie helfen mit und lernen Leute kennen.',
    organisation: 'Quartiertreff Sonnenhof (erfunden)',
    location: 'Zürich, Kreis 9',
    schedule: 'Mi 14–17 Uhr',
    hoursPerWeek: 3,
    seats: 3,
    germanLevel: null,
    permitRequirement: 'NONE',
    typicalDay: 'Den Raum vorbereiten, Gäste begrüssen, am Schluss gemeinsam aufräumen.',
    taskMix: { COMPANIONSHIP: 'MAIN', FOOD_SERVICE: 'ALSO' },
    desk: 'coordinator',
    startsInDays: 7,
    applicants: [{ stage: 'ACCEPTED', createdBy: 'RESIDENT' }],
  },
  {
    key: 'kitchen',
    contact: 'Herr Amrein',
    kind: 'EMPLOYMENT',
    title: 'Küchenhilfe am Mittag',
    description:
      'In einer Personalküche rüsten Sie Gemüse, richten Teller an und halten die Küche sauber.',
    organisation: 'Kantine Werkhof (erfunden)',
    location: 'Zürich, Kreis 5',
    schedule: 'Mo–Fr 9–14 Uhr',
    hoursPerWeek: 25,
    seats: 2,
    germanLevel: 'A1',
    permitRequirement: 'PERMIT_REQUIRED',
    typicalDay: 'Am Morgen rüsten und vorbereiten, am Mittag anrichten, danach abwaschen.',
    taskMix: { KITCHEN: 'MAIN', CLEANING: 'ALSO', CUSTOMER_CONTACT: 'NOT_INCLUDED' },
    desk: 'jobcoach',
    startsInDays: 21,
    applicants: [
      { stage: 'APPLIED', createdBy: 'STAFF' },
      { stage: 'INTERESTED', createdBy: 'RESIDENT' },
    ],
  },
  {
    key: 'warehouse',
    contact: 'Frau Keller',
    kind: 'EMPLOYMENT',
    title: 'Lager und Versand, Teilzeit',
    description:
      'Sie nehmen Ware an, räumen Regale ein und machen Pakete bereit. Schwere Dinge heben Sie zu zweit.',
    organisation: 'Lagerhaus Nordring (erfunden)',
    location: 'Schlieren',
    schedule: 'Mo–Do 13–18 Uhr',
    hoursPerWeek: 20,
    seats: 2,
    germanLevel: 'A2',
    permitRequirement: 'EMPLOYER_NOTIFIES',
    typicalDay: 'Lieferung prüfen, einräumen, ab 15 Uhr Pakete packen.',
    taskMix: { MANUAL_WORK: 'MAIN', IT: 'ALSO', CUSTOMER_CONTACT: 'NOT_INCLUDED' },
    desk: 'jobcoach',
    startsInDays: 28,
  },
  {
    key: 'care-intern',
    contact: 'Frau Sommer',
    kind: 'INTERNSHIP',
    title: 'Praktikum Alltagsbegleitung im Alterszentrum',
    description:
      'Drei Monate lang begleiten Sie ältere Menschen im Alltag und sehen, ob ein Pflegeberuf zu Ihnen passt.',
    organisation: 'Alterszentrum Birkenweg (erfunden)',
    location: 'Zürich, Kreis 11',
    schedule: 'Mo–Do, 8–14 Uhr',
    hoursPerWeek: 24,
    seats: 1,
    germanLevel: 'B1',
    permitRequirement: 'PERMIT_REQUIRED',
    typicalDay: 'Am Morgen spazieren oder vorlesen, am Mittag beim Essen helfen.',
    taskMix: { COMPANIONSHIP: 'MAIN', FOOD_SERVICE: 'ALSO', PERSONAL_CARE: 'NOT_INCLUDED' },
    desk: 'jobcoach',
    startsInDays: 35,
    applicants: [{ stage: 'INTERESTED', createdBy: 'RESIDENT' }],
  },
  {
    key: 'bike-intern',
    contact: 'Herr Graf',
    kind: 'INTERNSHIP',
    title: 'Praktikum in der Velowerkstatt',
    description:
      'Sie lernen, Velos zu prüfen und zu flicken. Vorkenntnisse sind nicht nötig, Freude am Handwerk schon.',
    organisation: 'Velowerkstatt Gleis 9 (erfunden)',
    location: 'Zürich, Kreis 5',
    schedule: 'Di–Fr 9–15 Uhr',
    hoursPerWeek: 22,
    seats: 1,
    germanLevel: 'A2',
    permitRequirement: 'PERMIT_REQUIRED',
    typicalDay: 'Velos annehmen, Bremsen und Licht prüfen, kleine Reparaturen.',
    taskMix: { MANUAL_WORK: 'MAIN', CUSTOMER_CONTACT: 'ALSO' },
    desk: 'jobcoach',
    startsInDays: 30,
  },
  {
    key: 'apprentice-painter',
    contact: 'Herr Weber',
    kind: 'APPRENTICESHIP',
    title: 'Lehrstelle Malerei, zwei Jahre',
    description:
      'Eine Lehre mit Berufsschule und Abschluss. Vorher sind fünf Schnuppertage möglich.',
    organisation: 'Malerei Farbton (erfunden)',
    location: 'Dübendorf',
    schedule: 'Mo–Fr, ein Tag Berufsschule',
    hoursPerWeek: 42,
    seats: 1,
    germanLevel: 'B1',
    permitRequirement: 'PERMIT_REQUIRED',
    typicalDay: 'Am Morgen Baustelle einrichten, dann streichen und abdecken im Team.',
    taskMix: { MANUAL_WORK: 'MAIN', OUTDOOR: 'ALSO' },
    desk: 'jobcoach',
    startsInDays: 120,
  },
  {
    key: 'garden',
    contact: 'Herr Frei',
    kind: 'COMMUNITY_SERVICE',
    title: 'Mithilfe im Gemeinschaftsgarten',
    description: 'Säen, giessen, ernten: Sie arbeiten draussen in einer kleinen Gruppe.',
    organisation: 'Gemeinschaftsgarten Bachwiese (erfunden)',
    location: 'Zürich, Kreis 12',
    schedule: 'Sa 9–12 Uhr',
    hoursPerWeek: 3,
    seats: 5,
    germanLevel: null,
    permitRequirement: 'NONE',
    typicalDay: 'Kurze Besprechung, dann Beete pflegen, zum Schluss ein gemeinsamer Znüni.',
    taskMix: { OUTDOOR: 'MAIN', MANUAL_WORK: 'ALSO' },
    desk: 'coordinator',
    startsInDays: 10,
    applicants: [{ stage: 'INTERESTED', createdBy: 'RESIDENT' }],
  },
  {
    key: 'library',
    contact: 'Frau Huber',
    kind: 'VOLUNTEERING',
    title: 'Vorlesen in zwei Sprachen',
    description:
      'Sie lesen Kindern Geschichten in Ihrer Sprache vor, jemand anderes liest sie auf Deutsch.',
    organisation: 'Leseecke Im Gut (erfunden)',
    location: 'Zürich, Kreis 3',
    schedule: 'Jeden zweiten Samstag, 10–12 Uhr',
    hoursPerWeek: 1,
    seats: 4,
    germanLevel: 'A1',
    permitRequirement: 'NONE',
    typicalDay: 'Buch aussuchen, eine halbe Stunde lesen, danach mit den Kindern malen.',
    taskMix: { COMPANIONSHIP: 'MAIN' },
    desk: 'coordinator',
    startsInDays: 12,
  },
  {
    key: 'sorting',
    contact: 'Frau Moser',
    kind: 'OCCUPATION_PROGRAMME',
    title: 'Kleider sortieren im Brockenhaus',
    description:
      'Ein begleiteter Einsatz mit festem Rhythmus. Eine Fachperson ist immer in der Nähe.',
    organisation: 'Brockenhaus Allerlei (erfunden)',
    location: 'Zürich, Kreis 6',
    schedule: 'Mo–Do 9–12 Uhr',
    hoursPerWeek: 12,
    seats: 4,
    germanLevel: 'A1',
    permitRequirement: 'EMPLOYER_NOTIFIES',
    typicalDay: 'Säcke öffnen, Kleider prüfen und sortieren, Regale auffüllen.',
    taskMix: { MANUAL_WORK: 'MAIN', CUSTOMER_CONTACT: 'ALSO' },
    desk: 'jobcoach',
    startsInDays: 7,
  },
  {
    key: 'draft-cleaning',
    kind: 'EMPLOYMENT',
    title: 'Reinigung am frühen Abend',
    description: 'Büros reinigen in einem Team von drei Personen.',
    organisation: 'Hausdienst Glanz (erfunden)',
    location: 'Zürich, Kreis 2',
    schedule: 'Mo–Fr 17–19 Uhr',
    hoursPerWeek: 10,
    seats: 2,
    germanLevel: 'A1',
    // Deliberately open: the draft shows what is still missing before publishing.
    permitRequirement: 'NONE',
    typicalDay: '',
    taskMix: { CLEANING: 'MAIN' },
    desk: 'jobcoach',
    status: 'DRAFT',
    startsInDays: 21,
  },
]
