import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'
import ts from 'typescript'

/**
 * The resident portal must not show German that bypassed the dictionary.
 *
 * The portal is translated; the staff UI is German by decision. Both are
 * right — and the seam between them leaks. A German string is a perfectly
 * valid string, so a page that is "Ukrainian except for the buttons" passes
 * every type check and every coverage check: the coverage gate can only see
 * keys that EXIST, and is blind to text that never went through the
 * dictionary at all. Residents saw exactly that — a Turkish page with German
 * chores, a German vote ("Dafür / Dagegen / Veto"), German dates, and the
 * server's German error messages under translated forms.
 *
 * This reads the portal's source as a syntax tree and fails on each way that
 * happened:
 *
 *   1. Text in markup: JSX text, or a text-bearing attribute (aria-label,
 *      title, placeholder, alt, label) given as a literal.
 *   2. German in any string literal: umlauts/ß, or common German words.
 *   3. Imports of the staff label layer: any `*_LABELS` map, or anything from
 *      `@/lib/constants` that is not a known non-text symbol.
 *   4. Dates formatted without the reader's locale (`formatDate(x)` defaults
 *      to de-CH; `toLocaleDateString('de-CH')`).
 *   5. A server's error message rendered straight through
 *      (`body.error || …`) instead of via `residentErrorText`.
 *   6. A `PageHeader` back link without `backLabel` — it defaults to "Zurück".
 *
 * ALLOWED lists the genuine exceptions, each with a reason, and is checked
 * for staleness so it cannot quietly reserve permission to leak.
 */

const ROOT = process.cwd()

/** The portal, plus the shared components only the portal renders in a translated context. */
const SCOPE = [
  'src/app/portal',
  'src/components/portal',
  'src/components/governance/AcknowledgeRulesPanel.tsx',
  'src/components/governance/NewProposalForm.tsx',
  'src/components/governance/ProposalList.tsx',
  'src/components/governance/RuleBookView.tsx',
]

/**
 * Genuine exceptions. `file` + `text` must match a finding exactly; an entry
 * that matches nothing fails the honesty test below.
 */
const ALLOWED: readonly { file: string; text: string; reason: string }[] = []

/** Symbols from `@/lib/constants` that carry no reader-facing text. */
const NON_TEXT_CONSTANTS = new Set(['SATISFACTION_EMOJIS', 'COMPLAINT_SUBJECT_IDS'])

/** Attributes whose value a reader sees or hears. */
const TEXT_ATTRIBUTES = new Set(['aria-label', 'title', 'placeholder', 'alt', 'label'])

/** Formatters whose locale argument defaults to German. */
const LOCALE_DEFAULTING_FORMATTERS = new Set([
  'formatDate',
  'formatDateTime',
  'formatDateShort',
  'formatDateLong',
  'formatCalendarDateLong',
  'formatZurichDateTime',
  'formatWeekdayDate',
])
const FORMATTER_MODULES = /^@\/lib\/utils(\/formatting|\/local-time)?$/

const UMLAUT = /[äöüÄÖÜß]/
const GERMAN_WORDS =
  /\b(der|die|das|den|dem|und|nicht|Sie|Ihre?[nmrs]?|mit|für|bei|eine?[nmrs]?|ist|oder|keine?[nmrs]?|wird|werden|wurde|noch|bitte|Bitte|Fehler|Speichern|Abbrechen|Schliessen|Zurück|Aufgabe|Wohnung|Meldung|Hinweis|vor|Tag|Tage|Tagen|Heute|Gestern)\b/

/** Symbols, numbers, emoji and the like — text with no letters is not language. */
const HAS_WORD = /\p{L}{2,}/u

export interface Finding {
  file: string
  line: number
  text: string
}

function filesIn(path: string): string[] {
  const abs = join(ROOT, path)
  if (statSync(abs).isFile()) return [path]
  return readdirSync(abs).flatMap((entry) => {
    if (entry === '__tests__') return []
    const child = join(path, entry)
    if (statSync(join(ROOT, child)).isDirectory()) return filesIn(child)
    return /\.(ts|tsx)$/.test(entry) ? [child] : []
  })
}

function attributeName(node: ts.JsxAttribute): string {
  return node.name.getText()
}

/** Every leak in one source text. Exported shape so the mutation test can feed it strings. */
export function findLeaks(file: string, source: string): Finding[] {
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
  const findings: Finding[] = []
  const add = (node: ts.Node, text: string) =>
    findings.push({ file, line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1, text })

  const formatterNames = new Set<string>()

  const visit = (node: ts.Node) => {
    // 3. Imports of the staff label layer.
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const from = node.moduleSpecifier.text
      const named = node.importClause?.namedBindings
      const names =
        named && ts.isNamedImports(named) ? named.elements.map((el) => el.name.text) : []
      for (const name of names) {
        if (/_LABELS$/.test(name)) add(node, `label-import: ${name} from ${from}`)
        else if (/^@\/lib\/constants(\/labels)?(\/|$)/.test(from) && !NON_TEXT_CONSTANTS.has(name))
          add(node, `label-import: ${name} from ${from}`)
        if (FORMATTER_MODULES.test(from) && LOCALE_DEFAULTING_FORMATTERS.has(name))
          formatterNames.add(name)
      }
      return // the module path itself is not reader-facing text
    }

    // 1. Text in markup.
    if (ts.isJsxText(node)) {
      const text = node.text.trim()
      if (HAS_WORD.test(text)) add(node, `jsx-text: ${text}`)
    }
    if (ts.isJsxAttribute(node) && TEXT_ATTRIBUTES.has(attributeName(node))) {
      const init = node.initializer
      const literal =
        init && ts.isStringLiteral(init)
          ? init.text
          : init &&
              ts.isJsxExpression(init) &&
              init.expression &&
              ts.isStringLiteralLike(init.expression)
            ? init.expression.text
            : null
      if (literal !== null && HAS_WORD.test(literal))
        add(node, `text-attribute: ${attributeName(node)}="${literal}"`)
    }

    // 6. PageHeader back link without its label.
    if (
      (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
      node.tagName.getText() === 'PageHeader'
    ) {
      const props = node.attributes.properties.map((p) =>
        ts.isJsxAttribute(p) ? attributeName(p) : '',
      )
      if (props.includes('backHref') && !props.includes('backLabel'))
        add(node, 'page-header: backHref without backLabel (defaults to German)')
    }

    // 2. German in any string literal.
    if (
      (ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)) &&
      !ts.isImportDeclaration(node.parent) &&
      !ts.isExportDeclaration(node.parent)
    ) {
      const text = node.text
      if (HAS_WORD.test(text) && (UMLAUT.test(text) || GERMAN_WORDS.test(text)))
        add(node, `german-string: ${text}`)
    }

    // 4. Dates without the reader's locale.
    if (ts.isCallExpression(node)) {
      const callee = node.expression
      if (ts.isIdentifier(callee) && formatterNames.has(callee.text) && node.arguments.length < 2) {
        add(node, `date-without-locale: ${node.getText()}`)
      }
      if (
        ts.isPropertyAccessExpression(callee) &&
        /^toLocale(Date|Time)?String$/.test(callee.name.text)
      ) {
        const first = node.arguments[0]
        if (!first || (ts.isStringLiteralLike(first) && first.text.startsWith('de')))
          add(node, `date-without-locale: ${node.getText()}`)
      }
    }

    // 5. A server's error rendered straight through.
    if (
      ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.name.text === 'error'
    ) {
      add(node, `server-error-passthrough: ${node.getText()}`)
    }

    ts.forEachChild(node, visit)
  }

  // One pass suffices: imports precede every call that could use them.
  visit(sf)
  return findings
}

function isAllowed(finding: Finding): boolean {
  return ALLOWED.some((entry) => entry.file === finding.file && entry.text === finding.text)
}

const files = SCOPE.flatMap(filesIn).map((file) => relative(ROOT, join(ROOT, file)))
const findings = files.flatMap((file) => findLeaks(file, readFileSync(join(ROOT, file), 'utf8')))

describe('the resident portal shows no German outside the dictionary', () => {
  it('finds portal source to check', () => {
    // Vacuity guard: if the paths move, the suite must not pass by reading nothing.
    expect(files.length).toBeGreaterThan(60)
  })

  it('introduces no leak', () => {
    const leaks = findings
      .filter((finding) => !isAllowed(finding))
      .map(({ file, line, text }) => `${file}:${line} ${text}`)
    expect({ leaks }).toEqual({ leaks: [] })
  })

  it('keeps the allow-list honest', () => {
    // A stale entry reserves permission to leak in a file that no longer
    // does, so the next real leak there would pass unnoticed.
    const stale = ALLOWED.filter(
      (entry) => !findings.some((f) => f.file === entry.file && f.text === entry.text),
    ).map((entry) => `${entry.file}: ${entry.text}`)
    expect({ stale }).toEqual({ stale: [] })
  })
})

describe('the leak detector can fail', () => {
  // Each mutation is a leak that really happened in this portal.
  const cases: [string, string, string][] = [
    ['jsx text', `export const A = () => <p>Kontakte und Notfall-Nummern</p>`, 'jsx-text'],
    ['aria-label', `export const A = () => <button aria-label="Schliessen" />`, 'text-attribute'],
    [
      'staff label map',
      `import { CHORE_LABELS } from '@/lib/config/household-tasks'\nexport const a = CHORE_LABELS`,
      'label-import',
    ],
    [
      'constants barrel',
      `import { UI_LABELS } from '@/lib/constants/labels'\nexport const a = UI_LABELS`,
      'label-import',
    ],
    ['german error string', `export const e = 'Bestätigung fehlgeschlagen'`, 'german-string'],
    ['template literal', 'export const f = (n: number) => `vor ${n} Tagen`', 'german-string'],
    [
      'date without locale',
      `import { formatDate } from '@/lib/utils'\nexport const d = formatDate(new Date())`,
      'date-without-locale',
    ],
    [
      'hard-coded de-CH',
      `export const d = new Date().toLocaleDateString('de-CH')`,
      'date-without-locale',
    ],
    [
      'server error',
      `export const m = (body: { error?: string }) => body.error || 'x'`,
      'server-error',
    ],
    [
      'back link',
      `export const P = () => <PageHeader title="x" backHref="/portal" />`,
      'page-header',
    ],
  ]

  it.each(cases)('catches %s', (_name, source, kind) => {
    const found = findLeaks('mutation.tsx', source).map((f) => f.text)
    expect(found.some((text) => text.startsWith(kind))).toBe(true)
  })

  it('leaves translated code alone', () => {
    const source = `
      import { formatDate } from '@/lib/utils'
      import { SATISFACTION_EMOJIS } from '@/lib/constants/labels/residents'
      export const A = ({ t, tag, body }: any) => (
        <PageHeader title={t('x')} backHref="/portal" backLabel={t('action.back')}>
          <button aria-label={t('action.close')}>✓ {formatDate(new Date(), tag)}</button>
          {residentErrorText(t, 'de', body.error)} {SATISFACTION_EMOJIS[0]}
        </PageHeader>
      )`
    expect(findLeaks('clean.tsx', source)).toEqual([])
  })
})
