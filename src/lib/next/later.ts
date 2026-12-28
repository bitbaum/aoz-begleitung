/** How far a step can be put off. Short on purpose: longer is forgetting. */
export const LATER_DAYS = [
  { days: 1, label: 'Morgen' },
  { days: 3, label: 'In 3 Tagen' },
  { days: 7, label: 'In einer Woche' },
] as const
