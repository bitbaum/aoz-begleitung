import type { PlannedKind } from './plan'

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024
export const IMPORT_MAX_PEOPLE = 5000

/** What the import tells the page. */
export interface ImportAnswer {
  columns: { heading: string; fills: string | null }[]
  people: {
    row: number
    name: string
    kind: PlannedKind
    notes: string[]
    residentId: string | null
  }[]
  /** Null while it is only a preview. */
  saved: { created: number; filled: number } | null
}
