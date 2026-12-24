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
