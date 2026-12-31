import { SEM_SOURCE, SWISS_WORK_ROUTE } from './schweiz'
import type { FreizeitSource, JobSource, Region } from './types'

/**
 * The city of Zürich.
 *
 * No free-time source publishes a usable official feed of dated events
 * (checked against the live sites 2026-12-08), so these are links, not
 * imports. If one ever opens a feed, it gets an adapter then, not before.
 * Links go to the homepage of each source, never to a deep page that moves.
 * Names are proper names and stay as written in every language; the one-line
 * description is translated (`freizeit.source.<id>`).
 */
const FREE_TIME: readonly FreizeitSource[] = [
  {
    id: 'maps',
    name: 'MAPS Züri Agenda',
    url: 'https://www.maps-agenda.ch',
    topic: 'agenda',
    feed: `API antwortet 403, robots.txt 500 → als gesperrt behandelt. Ein AOZ-Produkt: Zugang bei AOZ anfragen.`,
  },
  {
    id: 'unbezahlbar',
    name: 'Zürich unbezahlbar',
    url: 'https://www.zuerichunbezahlbar.ch',
    topic: 'culture',
    feed: 'Kein Feed.',
  },
  {
    id: 'localcities',
    name: 'Localcities',
    url: 'https://www.localcities.ch',
    topic: 'agenda',
    feed: 'Nur HTML.',
  },
  {
    id: 'gz',
    name: 'Gemeinschaftszentren Zürich',
    url: 'https://gz-zh.ch',
    topic: 'meet',
    feed: 'API /wp-json/gz/v1/angebote braucht einen Schlüssel: bei den GZ anfragen.',
  },
  {
    id: 'pbz',
    name: 'PBZ Bibliotheken',
    url: 'https://www.pbz.ch',
    topic: 'learning',
    feed: 'Unbeworbener RSS (pbz.ch/feed/?post_type=event), aber ohne Veranstaltungsdaten.',
  },
  {
    id: 'sport',
    name: 'Sportamt Stadt Zürich',
    url: 'https://www.stadt-zuerich.ch/sport',
    topic: 'sport',
    feed: 'Statisches HTML (auch das Kinderangebot). Open-Data-API von zuerich.com sperrt automatische Abrufe (nicht verifiziert).',
  },
  {
    id: 'deutsch',
    name: 'Deutschkurse Stadt Zürich',
    url: 'https://www.stadt-zuerich.ch/deutschkurse',
    topic: 'learning',
    feed: 'Suche per POST. Open-Data-GeoJSON listet subventionierte Kursorte (CC0), keine datierten Kurse.',
  },
  {
    id: 'oja',
    name: 'OJA Offene Jugendarbeit',
    url: 'https://www.oja.ch',
    topic: 'youth',
    feed: 'Programme als PDF.',
  },
  {
    id: 'tandem',
    name: `AOZ Tandem`,
    url: 'https://www.aoz.ch',
    topic: 'meet',
    feed: 'Calendly, kein Feed. Im Portal gibt es «Tandem» selbst.',
  },
]

/**
 * Checked 2026-12-28. The city's robots.txt leaves its job pages open and its
 * sitemap lists them daily. The canton's list may only be used with its
 * consent; Job-Room, benevol and the commercial boards forbid reading by
 * machine or ask for consent. Whoever says yes gets a line here.
 */
const JOBS: readonly JobSource[] = [
  {
    id: 'stadt-zuerich',
    employer: 'Stadt Zürich',
    place: 'Zürich',
    sitemap: 'https://jobs.stadt-zuerich.ch/sitemap.xml',
    jobPrefix: 'https://jobs.stadt-zuerich.ch/job/',
  },
]

export const zuerich: Region = {
  emergency: { police: '117', ambulance: '144' },
  freeTime: FREE_TIME,
  jobSources: JOBS,
  usualWorkRoute: SWISS_WORK_ROUTE,
  discountCard: {
    name: 'KulturLegi',
    url: 'https://www.kulturlegi.ch/zuerich',
    feed: 'Nur ein internes, undokumentiertes JSON für die ganze Schweiz, ohne Region.',
  },
  // Canton Zurich and SEM, checked 2026-12-07. @see config/work-permits.ts
  permitRulesChecked: true,
  permitSources: [
    {
      id: 'zh',
      href: 'https://www.zh.ch/de/wirtschaft-arbeit/erwerbstaetigkeit-auslaender/erwerbstaetige-im-asylbereich.html',
      labelKey: 'board.sourceZh',
    },
    SEM_SOURCE,
  ],
}
