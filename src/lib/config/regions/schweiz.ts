import type { PermitSource, Region } from './types'

export const SEM_SOURCE: PermitSource = {
  id: 'sem',
  href: 'https://www.sem.admin.ch/de/faq-erwerbstaetige-asylbereich',
  labelKey: 'board.sourceSem',
}

/**
 * Work with permits B, F and S is notified by the employer, no permit needed
 * (SEM, read 2026-12-28; S since 2025-10-23). Permit N still needs one.
 */
export const SWISS_WORK_ROUTE = 'EMPLOYER_NOTIFIES'

/**
 * Anywhere in Switzerland whose canton nobody has read up on yet. Enough to
 * start with, and never wrong: what depends on the canton is left to the team.
 */
export const schweiz: Region = {
  emergency: { police: '117', ambulance: '144' },
  freeTime: [],
  jobSources: [],
  usualWorkRoute: SWISS_WORK_ROUTE,
  discountCard: {
    name: 'KulturLegi',
    url: 'https://www.kulturlegi.ch',
    feed: 'Nur ein internes, undokumentiertes JSON für die ganze Schweiz, ohne Region.',
  },
  permitRulesChecked: false,
  permitSources: [SEM_SOURCE],
}
