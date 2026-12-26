/** What visitors answer at the end of a walkthrough, kept beside the notes on prospects. */
export const DEMO_SUBJECT = 'demo'
export const DEMO_ANSWER_KIND = 'demo-answer'
export const DEMO_ANSWERS = ['yes', 'partly', 'no'] as const

export const DEMO_ANSWER_LABELS: Record<string, string> = {
  yes: 'Ja, das würde helfen',
  partly: 'Zum Teil',
  no: 'Nein',
}
