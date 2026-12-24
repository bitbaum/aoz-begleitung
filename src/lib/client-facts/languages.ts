import { CEFR_LEVELS, type CefrLevel } from '@/lib/config/learning'

/**
 * The languages a client speaks, wherever they said so first.
 *
 * They tick them in their profile or write them in their CV. A page that needs
 * them again starts from both, so nobody enters a language twice; nothing is
 * stored until the client saves that page themselves.
 */
export function knownLanguages(
  profile: readonly string[] | null | undefined,
  career: readonly { code: string }[] = [],
): string[] {
  const codes = [...(profile ?? []), ...career.map((row) => row.code)]
  return [...new Set(codes.map((code) => code.trim().toLowerCase()))].filter(
    (code) => code !== '' && code !== 'other',
  )
}

/**
 * The best level a completed language test proves, by language. Offered to the
 * CV, so a certificate entered under «Lernen» is not typed a second time.
 */
export function provenLevels(
  tests: readonly { languageCode: string | null; cefrLevel: string | null }[],
): Record<string, CefrLevel> {
  const best: Record<string, CefrLevel> = {}
  for (const { languageCode, cefrLevel } of tests) {
    const rank = CEFR_LEVELS.indexOf(cefrLevel as CefrLevel)
    if (!languageCode || rank < 0) continue
    const code = languageCode.trim().toLowerCase()
    if (!best[code] || rank > CEFR_LEVELS.indexOf(best[code])) best[code] = CEFR_LEVELS[rank]
  }
  return best
}
