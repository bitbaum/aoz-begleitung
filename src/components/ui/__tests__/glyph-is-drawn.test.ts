/**
 * A `GlyphName` is a word until `<Glyph>` draws it. When the emoji became
 * drawn icons (2026-12-24), eight places kept printing the value, so staff
 * read «check Rauchen erlaubt» and «box Zimmer 1».
 */
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative } from 'path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', '..', '..')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) return entry === '__tests__' ? [] : files(full)
    return full.endsWith('.tsx') ? [full] : []
  })
}

const NAMES = [
  ...readFileSync(join(SRC, 'lib/config/glyphs.ts'), 'utf8').matchAll(/^ {2}\| '([\w-]+)'/gm),
].map((m) => m[1])

/** Icon names written where JSX prints them, rather than handed to `<Glyph name=`. */
export function printedGlyphs(source: string): string[] {
  const names = NAMES.join('|')
  const asText = [
    // {ok ? 'check' : 'x'} as a child
    new RegExp(`(?<!=)\\{[^{}\\n]*\\? '(?:${names})' : '(?:${names})'\\}`, 'g'),
    // {SPOT_TYPE_ICONS[…]} as a child
    /(?<!=)\{\s*[A-Z_]+_ICONS\[[^\]]*\]\s*\}/g,
  ]
  return asText.flatMap((pattern) => source.match(pattern) ?? [])
}

describe('icon names are drawn, never printed', () => {
  it('knows the names', () => expect(NAMES).toContain('check'))

  it('holds in every component and page', () => {
    const hits = files(SRC).flatMap((file) =>
      printedGlyphs(readFileSync(file, 'utf8')).map((hit) => `${relative(SRC, file)}: ${hit}`),
    )
    expect(hits).toEqual([])
  })

  it('tells a printed name from a drawn one', () => {
    expect(printedGlyphs(`<b>{ok ? 'check' : 'x'}</b>`)).toHaveLength(1)
    expect(printedGlyphs(`<b>{SPOT_TYPE_ICONS[spot.type]}</b>`)).toHaveLength(1)
    expect(printedGlyphs(`<Glyph name={ok ? 'check' : 'x'} />`)).toEqual([])
  })
})
