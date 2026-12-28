/** What a colleague can ask of the AI beside a draft. */
export const DRAFT_WISHES = ['answer', 'simpler', 'shorter', 'warmer'] as const
export type DraftWish = (typeof DRAFT_WISHES)[number]

export const DRAFT_WISH_LABELS: Record<DraftWish, string> = {
  answer: 'Antwort entwerfen',
  simpler: 'Einfacher',
  shorter: 'Kürzer',
  warmer: 'Persönlicher',
}
