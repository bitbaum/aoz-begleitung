import type { PermitSource, Region } from './types'

export const SEM_SOURCE: PermitSource = {
  id: 'sem',
  href: 'https://www.sem.admin.ch/de/faq-erwerbstaetige-asylbereich',
  labelKey: 'board.sourceSem',
}

/**
 * Anywhere in Switzerland whose canton nobody has read up on yet. Enough to
 * start with, and never wrong: what depends on the canton is left to the team.
 */
export const schweiz: Region = {
  freeTime: [],
  discountCard: {
    name: 'KulturLegi',
    url: 'https://www.kulturlegi.ch',
    feed: 'Nur ein internes, undokumentiertes JSON für die ganze Schweiz, ohne Region.',
  },
  permitRulesChecked: false,
  permitSources: [SEM_SOURCE],
}
