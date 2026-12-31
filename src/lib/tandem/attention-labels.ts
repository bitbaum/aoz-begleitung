import type { AttentionKind } from './attention'

/** What the coordination should do, in the words of the /tandems list. */
export const ATTENTION_LABELS: Record<AttentionKind, string> = {
  TALK: 'Möchte mit Ihnen sprechen',
  FIND_PARTNER: 'Sucht ein Tandem',
  INVITE_TO_TALK: 'Neu angemeldet: zum Erstgespräch einladen',
  CHECK_VOLUNTEER: 'Erstgespräch war: Prüfung abschliessen',
  ACTIVATE_VOLUNTEER: 'Geprüft, der Zugang ist noch zu öffnen',
  NO_FIRST_MEETING: 'Noch kein erstes Treffen',
  PROPOSAL_STALE: 'Vorschlag seit über einer Woche offen',
  QUIET: 'Seit vier Wochen kein Treffen',
  NOT_SIGNED_IN: 'Hat sich noch nie angemeldet: Link senden',
}
