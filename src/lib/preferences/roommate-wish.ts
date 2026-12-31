/**
 * What somebody wishes for in the people they live with: an age group and
 * their own words, kept as one text. The form shows both again, so answering
 * one never wipes the other.
 */
const AGE = 'Altersgruppe: '

export interface RoommateWish {
  ageRange: string
  words: string
}

export function composeRoommateWish({ ageRange, words }: Partial<RoommateWish>): string | null {
  return (
    [ageRange ? `${AGE}${ageRange}` : null, words?.trim() || null].filter(Boolean).join('. ') ||
    null
  )
}

export function parseRoommateWish(stored: string | null | undefined): RoommateWish {
  const text = stored ?? ''
  const match = text.startsWith(AGE)
    ? /^([^.\s]+)(?:\. ([\s\S]*))?$/.exec(text.slice(AGE.length))
    : null
  return match ? { ageRange: match[1], words: match[2] ?? '' } : { ageRange: '', words: text }
}
