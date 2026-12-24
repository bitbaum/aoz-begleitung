/**
 * What the pilot is meant to change, against a baseline measured by hand
 * before the start. Hypotheses, never results: a page that shows one says
 * «Ziel» next to it.
 */
export const PILOT_TARGETS = {
  incidents: { label: 'Konflikte pro Monat', reductionPct: 30 },
  relocations: { label: 'Umzüge wegen Konflikten', reductionPct: 50 },
  mediation: { label: 'Mediationsstunden pro Woche', reductionPct: 40 },
} as const
