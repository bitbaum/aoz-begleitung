import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { BRANDS } from '../brand'
import { MODULES, isPathOn, isPermissionOn, moduleOfPath } from '../modules'

/**
 * The product can be sold to someone else: one preset file, no other edit.
 *
 * That promise breaks one string at a time, so this reads every string and
 * every piece of JSX text in `src` and refuses the words an operator chooses:
 * the organisation, what it calls the people it serves, where it can be
 * reached, and the address of one installation. Say `BRAND.orgName`,
 * `BRAND.clientTerm`, `BRAND.careTeam`, `BRAND.contact`, `publicSiteHost()`.
 */
const SRC = path.resolve(__dirname, '../../..')
/** What only one organisation can be reached at: its numbers and its mail. */
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const ITS_CONTACTS = [
  BRANDS.aoz.contact.emergencyPhone,
  BRANDS.aoz.contact.maintenancePhone,
  BRANDS.aoz.contact.maintenanceEmail,
]
  .map(escaped)
  .join('|')
const OPERATOR_WORDS = new RegExp(
  `\\bAOZ\\b|aoz\\.ch|Klient\\*in|\\b(in|aus|à|from|around) Z[üu]rich\\b|orangecat\\.ch|Züri-S|${ITS_CONTACTS}`,
)

/** Files that may name AOZ because AOZ is what they are about. */
const ALLOWED = [
  /^lib\/config\/operators\//,
  // Real public places in one region, where AOZ is one of them.
  /^lib\/config\/regions\//,
  // A process.env key an installed server already sets.
  /^lib\/ai\/provider\.ts$/,
  // Who runs this installation: one file, beside the presets.
  /^lib\/config\/vendor\.ts$/,
]

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(full)
    return /\.tsx?$/.test(entry.name) ? [full] : []
  })
}

function operatorWordsIn(file: string): string[] {
  const text = readFileSync(file, 'utf8')
  if (!OPERATOR_WORDS.test(text)) return []
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    const readable =
      ts.isStringLiteralLike(node) ||
      ts.isJsxText(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    if (readable && OPERATOR_WORDS.test(node.text)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))
      found.push(`${path.relative(SRC, file)}:${line + 1} ${node.text.trim().slice(0, 70)}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('a new operator is one file', () => {
  it('no string outside the presets names an operator or its words', () => {
    const hits = sources(SRC)
      .filter((file) => !ALLOWED.some((rule) => rule.test(path.relative(SRC, file))))
      .flatMap(operatorWordsIn)
    expect(hits).toEqual([])
  })

  it.each(['muster', 'beispiel'] as const)('%s shares no name, word or number with AOZ', (id) => {
    const { aoz } = BRANDS
    const facts = (brand: typeof aoz) => [
      brand.shortName,
      brand.orgName,
      brand.productName,
      brand.tagline,
      brand.clientTerm,
      brand.clientTermPlural,
      brand.careTeam,
      brand.codePrefix,
      brand.residentCodePrefix,
      brand.colors.mark,
      brand.colors.action,
      brand.contact.emergencyPhone,
      brand.contact.maintenanceEmail,
    ]
    const theirs = new Set(facts(aoz))
    expect(facts(BRANDS[id]).filter((fact) => theirs.has(fact))).toEqual([])
  })

  it('every operator but the default has its own colours, or takes the default ones', () => {
    const css = readFileSync(path.join(SRC, 'app/globals.css'), 'utf8')
    for (const brand of Object.values(BRANDS)) {
      if (brand.colors.mark === BRANDS.aoz.colors.mark) continue
      expect(css).toContain(`:root[data-brand='${brand.id}'] {`)
      expect(css).toContain(`:root[data-brand='${brand.id}'][data-theme='dark']`)
    }
  })
})

describe('modules', () => {
  const { modules } = BRANDS.muster

  it('switching one off removes its addresses and its permissions', () => {
    expect(isPathOn('/tandems/abc', modules)).toBe(false)
    expect(isPathOn('/portal/learning?tab=x', modules)).toBe(false)
    expect(isPermissionOn('tandem:coordinate', modules)).toBe(false)
  })

  it('leaves the core and the other modules alone', () => {
    expect(isPathOn('/residents', modules)).toBe(true)
    expect(isPathOn('/marketplace', modules)).toBe(true)
    expect(isPathOn('/tandemsomething', modules)).toBe(true)
    expect(isPermissionOn('residents:read', modules)).toBe(true)
  })

  it('no address and no permission belongs to two modules', () => {
    const paths = MODULES.flatMap((module) => module.paths)
    const permissions = MODULES.flatMap((module) => module.permissions)
    expect(new Set(paths).size).toBe(paths.length)
    expect(new Set(permissions).size).toBe(permissions.length)
    expect(moduleOfPath('/')).toBeNull()
  })
})
