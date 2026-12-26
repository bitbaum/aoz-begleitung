/**
 * Staff-facing messaging labels.
 *
 * German only, like every other staff surface: caseworkers work in German, and
 * the translated dictionaries exist for residents, who may not read it. The
 * resident side of this same feature goes through `lib/i18n` instead.
 */
export const MESSAGES_LABELS = {
  inboxTitle: 'Nachrichten',
  waitingSuffix: 'warten auf eine Antwort',
  allAnswered: 'Alles beantwortet.',
  empty: 'Noch keine Gespräche.',
  threadEmpty: 'Noch keine Nachrichten. Schreiben Sie die erste.',
  threadTitle: 'Gespräch',
  settle: 'Keine Antwort nötig',
  write: 'Nachricht',
  /** Who reads along, and that nothing is translated: said where staff write. */
  readBy: {
    TEAM: 'Das lesen Betreuung und Sozialarbeit. Ihre Nachricht wird nicht übersetzt.',
    JOB: 'Das liest nur das Jobcoaching. Ihre Nachricht wird nicht übersetzt.',
    VOLUNTEERING: 'Das liest nur die Freiwilligenarbeit. Ihre Nachricht wird nicht übersetzt.',
  },
} as const
