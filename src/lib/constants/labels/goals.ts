/** The team's words around a client's goals; the goals themselves are in the dictionaries. */
export const GOAL_LABELS = {
  title: 'Möchte erreichen',
  helps: (name: string) => `${name} hilft dabei`,
  nobody: 'Noch niemand hilft dabei',
  take: 'Ich kümmere mich',
  filter: 'Ziel',
  wants: 'Möchte',
} as const
