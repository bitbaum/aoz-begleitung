import type { MessageKey } from '@/lib/i18n'
import { BRAND } from './brand'

/**
 * Where free time in Zürich is listed — the sources the AOZ Freizeit page
 * points to. ONE list, read by the portal's «Mehr entdecken» cards and the
 * staff page `/activities/sources`.
 *
 * No source publishes a usable official feed of dated events (checked against
 * the live sites 2026-12-08, `docs/HANDOFF-F4.md` → Feed research), so these
 * are links, not imports. Staff — or residents via «Aktivität vorschlagen» —
 * paste a link and the user-invoked AI fill drafts the activity. If a source
 * ever opens a feed, it gets an adapter and a per-source auto-publish setting
 * then, not before.
 *
 * Links go to the homepage of each source, never to a deep page that moves.
 * Names are proper names and stay as written in every language; the one-line
 * description is translated (`freizeit.source.<id>`).
 */
export interface FreizeitSource {
  id: string
  name: string
  url: string
  /** What the reader finds there, for the card's icon and the staff list. */
  topic: 'agenda' | 'culture' | 'sport' | 'learning' | 'youth' | 'meet'
  /** Staff-only, German: what the feed check found. */
  feed: string
}

export const FREIZEIT_SOURCES: readonly FreizeitSource[] = [
  {
    id: 'maps',
    name: 'MAPS Züri Agenda',
    url: 'https://www.maps-agenda.ch',
    topic: 'agenda',
    feed: `API antwortet 403, robots.txt 500 → als gesperrt behandelt. Ein ${BRAND.orgName}-Produkt: Zugang bei ${BRAND.orgName} anfragen.`,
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
    name: `${BRAND.orgName} Tandem`,
    url: 'https://www.aoz.ch',
    topic: 'meet',
    feed: 'Calendly, kein Feed. Im Portal gibt es «Tandem» selbst.',
  },
]

/** The KulturLegi: 30–70 % off culture, sport and courses with a low income. */
export const KULTURLEGI = {
  name: 'KulturLegi',
  url: 'https://www.kulturlegi.ch/zuerich',
  feed: 'Nur ein internes, undokumentiertes JSON für die ganze Schweiz, ohne Region.',
} as const

export function freizeitSourceKey(id: string): MessageKey {
  return `freizeit.source.${id}` as MessageKey
}
