import type { AttentionKind } from './attention'

/** What the coordination should do, in the words of the /tandems list. */
export const ATTENTION_LABELS: Record<AttentionKind, string> = {
  TALK: 'möchte mit Ihnen sprechen',
  FIND_PARTNER: 'sucht ein Tandem',
  INVITE_TO_TALK: 'neu angemeldet: zum Erstgespräch einladen',
  CHECK_VOLUNTEER: 'Erstgespräch war: Prüfung abschliessen',
  ACTIVATE_VOLUNTEER: 'geprüft, der Zugang ist noch zu öffnen',
  NO_FIRST_MEETING: 'noch kein erstes Treffen',
  PROPOSAL_STALE: 'Vorschlag seit über einer Woche offen',
  QUIET: 'seit vier Wochen kein Treffen',
  NOT_SIGNED_IN: 'hat sich noch nie angemeldet: Link senden',
}
