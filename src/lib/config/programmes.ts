/**
 * Programmes a listing can belong to — SSOT for the optional `programme` on a
 * listing, the staff form's select, the AI hint and the portal filter.
 *
 * A programme is not a kind of work: «Gastrokurs» is a course with a kitchen
 * placement, GEP is an occupation programme with a job coach. Clients ask for
 * them by name ("is there a place in the Gastrokurs?"), so the board can be
 * filtered by them.
 *
 * Sources (checked 2026-12-07): https://www.aoz.ch/gep (GEP Berufliche
 * Integration: Gemeinnützige Einsatzplätze at 700+ public and non-profit
 * sites, with a job coach, for people on social assistance with German A1+,
 * 6–12 months) and the AOZ offers Potenzialabklärung, Gastrokurs, Brockito,
 * Züri rollt, Veloplus-Academy, Handwerkstatt, Pflegekurs SRK, Reinigungskurs;
 * the canton's IAZH offers (Integrationsagenda Zürich) are not open to people
 * with N.
 *
 * Which of them exist here is the operator's (`Operator.programmes`).
 */
import { BRAND } from './brand'
import { ALL_PROGRAMMES, type ProgrammeId } from './programme-ids'

export type { ProgrammeId }

export const PROGRAMMES: readonly ProgrammeId[] = BRAND.programmes

/** Staff-side names (German). The portal reads i18n keys. */
export const PROGRAMME_LABELS: Record<ProgrammeId, string> = {
  GEP: 'GEP Berufliche Integration (Gemeinnützige Einsatzplätze)',
  POTENZIALABKLAERUNG: 'Potenzialabklärung',
  GASTROKURS: 'Gastrokurs',
  BROCKITO: 'Brockito',
  ZUERI_ROLLT: 'Züri rollt',
  VELOPLUS_ACADEMY: 'Veloplus-Academy',
  HANDWERKSTATT: 'Handwerkstatt',
  PFLEGEKURS_SRK: 'Pflegekurs SRK',
  REINIGUNGSKURS: 'Reinigungskurs',
  IAZH: 'Angebot der Integrationsagenda Kanton Zürich (IAZH)',
  OTHER: 'Anderes Programm',
}

/**
 * Programmes that are not open to people with an N permit. A LABEL on the
 * board, never a gate: the person decides, with their team.
 */
export const PROGRAMMES_NOT_FOR_N: ReadonlySet<ProgrammeId> = new Set(['IAZH'])

export function isProgramme(value: unknown): value is ProgrammeId {
  return typeof value === 'string' && (ALL_PROGRAMMES as readonly string[]).includes(value)
}

/** A stored value read defensively: an unknown id is no programme, not a crash. */
export function readProgramme(value: unknown): ProgrammeId | null {
  return isProgramme(value) ? value : null
}
