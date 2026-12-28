import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { BRANDS } from '@/lib/config/brand'
import { LOCALES } from '../locales'
import { catalogueOf, staffLanguageOf } from '../../../../scripts/staff-language/rules.cjs'
import { isStaffSource, staffTexts, translate } from '../../../../scripts/staff-language/texts.cjs'

/**
 * The staff side in French and English: every German text has its translation,
 * and swapping them leaves working code. @see scripts/staff-language/texts.cjs
 */
const ROOT = path.resolve(__dirname, '../../../..')
const german: Map<string, string[]> = staffTexts(ROOT)
const read = (language: string): Record<string, string> =>
  JSON.parse(readFileSync(catalogueOf(language), 'utf8'))
const holes = (text: string) => [...new Set(text.match(/\{\d+\}/g) ?? [])].sort().join()

describe.each(['fr', 'en'])('the staff side in %s', (language) => {
  const catalogue = read(language)

  it('says everything the German says', () => {
    const missing = [...german].filter(([text]) => !Object.hasOwn(catalogue, text))
    expect(missing.map(([text, places]) => `${places[0]} «${text}»`)).toEqual([])
  })

  it('holds nothing the product no longer says', () => {
    expect(Object.keys(catalogue).filter((text) => !german.has(text))).toEqual([])
  })

  it('keeps every value a text is filled with', () => {
    const broken = Object.entries(catalogue).filter(([from, to]) => holes(from) !== holes(to))
    expect(broken).toEqual([])
  })

  it('leaves working code behind', () => {
    const broken = readdirSync(path.join(ROOT, 'src'), { recursive: true, encoding: 'utf8' })
      .filter((file) => isStaffSource(`/src/${file}`))
      .filter((file) => {
        const source = translate(
          readFileSync(path.join(ROOT, 'src', file), 'utf8'),
          file,
          catalogue,
        )
        const { parseDiagnostics } = ts.createSourceFile(
          file,
          source,
          ts.ScriptTarget.Latest,
          false,
          file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
        ) as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }
        return parseDiagnostics.length > 0
      })
    expect(broken).toEqual([])
  }, 60_000)
})

describe('swapping a text', () => {
  const swap = (source: string, words: Record<string, string>) => translate(source, 'a.tsx', words)

  it('reaches strings, templates, attributes and page text, and nothing else', () => {
    expect(
      swap(
        "import a from 'Haus'\nconst b = { de: 'Haus', Haus: 'Haus', c: `${n} von ${m}` } // Haus\nconst d = <p className=\"Haus\" title=\"Haus\">Haus <b /> ab</p>",
        { Haus: "l'abri", '{0} von {1}': 'sur {1}, {0}', ab: 'dès' },
      ),
    ).toBe(
      "import a from 'Haus'\nconst b = { de: 'Haus', Haus: \"l'abri\", c: `sur ${m}, ${n}` } // Haus\nconst d = <p className=\"Haus\" title={\"l'abri\"}>l'abri <b /> dès</p>",
    )
  })

  it('starts a text with a capital when it starts with what clients are called', () => {
    const capital = (name: string) =>
      `(BRAND.${name}.charAt(0).toUpperCase() + BRAND.${name}.slice(1))`
    expect(
      swap(
        'const a = { b: BRAND.clientTerm, c: `Neue ${BRAND.clientTerm}`, d: `Freie ${BRAND.clientTerm}` }',
        { 'Neue {0}': 'Nouveau {0}', 'Freie {0}': '{0} libres' },
      ),
    ).toBe(
      `const a = { b: ${capital('clientTerm')}, c: \`Nouveau \${BRAND.clientTerm}\`, d: \`\${${capital('clientTerm')}} libres\` }`,
    )
  })

  it('keeps the line breaks of a letter', () => {
    expect(
      swap("const a = 'Guten Tag\\n\\nBis bald'", {
        'Guten Tag\n\nBis bald': 'Bonjour\n\nÀ bientôt',
      }),
    ).toBe('const a = "Bonjour\\n\\nÀ bientôt"')
  })
})

it('the build reads the language the preset names', () => {
  for (const brand of Object.values(BRANDS)) {
    expect(staffLanguageOf(brand.id)).toBe(brand.staffLanguage)
    expect(LOCALES[brand.staffLanguage]).toBeDefined()
  }
  expect(staffLanguageOf(undefined)).toBe('de')
})
