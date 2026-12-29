/**
 * The staff side in another language.
 *
 * It is written in German, in place: a page says `Neue Meldung`. An
 * organisation that works in French or English sets `staffLanguage` in its
 * preset, and its BUILD swaps each text for the entry of
 * `src/lib/i18n/staff/<language>.json`, keyed by the German. Pages, labels and
 * server messages stay plain to write, a German build is not touched at all,
 * and nobody's browser downloads a language they do not read.
 *
 * This module finds the texts. The loader replaces them, the test
 * (`staff-language.test.ts`) lists the ones nobody has translated.
 *
 * What clients read is not here: they choose their own language, from
 * `src/lib/i18n/dictionaries`.
 */
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

/** Not staff texts: storage, the clients' languages, the invented demo, selling, words only compared with. */
const LEFT_IN_GERMAN = [
  /\/__tests__\/|\.test\.tsx?$|\/test-utils\//,
  /\/lib\/db\//,
  /\/lib\/i18n\//,
  /\/lib\/simulation\/|\/components\/simulation\/|\/lib\/seed\/|\/lib\/data\//,
  /\/lib\/constants\/labels\/marketing\.|\/components\/marketing\/|\/app\/\(public\)\//,
  /\/lib\/tandem\/public-copy|\/lib\/config\/survey-templates/,
  /\/lib\/config\/(operators|regions\/zuerich|presentations|growth|call-guide|conversations|walkthrough)/,
  /\/lib\/office\/growth|\/components\/(office\/Growth|presentation\/)/,
  /\/lib\/people-import\/words|\/lib\/config\/task-words/,
  /\/app\/portal\/|\/components\/portal\//,
]

const isStaffSource = (file) =>
  /\.tsx?$/.test(file) && !LEFT_IN_GERMAN.some((pattern) => pattern.test(file.replace(/\\/g, '/')))

/** Values under these names are one text in several languages already. */
const LANGUAGES = new Set(['de', 'en', 'fr', 'uk', 'ru', 'ar', 'fa', 'ti', 'tr', 'sq', 'so'])

/** Attributes that hold names for the machine. */
const MACHINE_ATTRIBUTES = new Set(
  `className class href id name htmlFor type key role src method rel target variant size as
   autoComplete inputMode pattern form lang dir`.split(/\s+/),
)

/** The text without its layout in the source. JSX folds line breaks, a string keeps them. */
const keyOf = (text) =>
  text
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim()
const jsxKeyOf = (text) => text.replace(/\s+/g, ' ').trim()

const nameOf = (node) =>
  node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) ? node.name.text : null

/** Parts of a file that never reach a reader as words. */
function isSkipped(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node))
    return true
  if (ts.isEnumDeclaration(node) || ts.isTypeAliasDeclaration(node)) return true
  if (ts.isInterfaceDeclaration(node)) return true
  if (ts.isJsxAttribute(node)) {
    const name = node.name.getText()
    return MACHINE_ATTRIBUTES.has(name) || name.startsWith('data-')
  }
  if (ts.isPropertyAssignment(node)) return LANGUAGES.has(nameOf(node))
  if (ts.isCallExpression(node)) return /^(logger|console)\b/.test(node.expression.getText())
  return false
}

/** Every text in the file, outermost first: `{ key, node }`. */
function textsIn(source, fileName) {
  const kind = fileName.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, kind)
  const texts = []
  const visit = (node) => {
    if (isSkipped(node)) return
    if (ts.isTaggedTemplateExpression(node)) {
      if (ts.isTemplateExpression(node.template))
        node.template.templateSpans.forEach((span) => visit(span.expression))
      return
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const isName =
        (ts.isPropertyAssignment(node.parent) && node.parent.name === node) ||
        ts.isExpressionStatement(node.parent)
      if (!isName) texts.push({ key: keyOf(node.text), node })
      return
    }
    if (ts.isJsxText(node)) {
      const key = jsxKeyOf(node.text)
      if (key) texts.push({ key, node })
      return
    }
    if (ts.isTemplateExpression(node)) {
      const parts = node.templateSpans.map((span, index) => `{${index}}${span.literal.text}`)
      texts.push({ key: keyOf(node.head.text + parts.join('')), node })
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return { file, texts }
}

/** The file with every text the catalogue knows in the other language. */
function translate(source, fileName, catalogue) {
  const { file, texts } = textsIn(source, fileName)
  const words = new Map(
    texts
      .filter(({ key }) => Object.hasOwn(catalogue, key) && catalogue[key] !== key)
      .map(({ key, node }) => [node, catalogue[key]]),
  )

  /**
   * German writes «Klient*in» with a capital anywhere, other languages only at
   * the start: of a text, or where the word is a label by itself.
   */
  const isTerm = (node) =>
    /^BRAND\.(clientTerm|clientTermPlural|careTeam)$/.test(node.getText(file))
  const capital = (term) => `(${term}.charAt(0).toUpperCase() + ${term}.slice(1))`
  const isLabel = (node) =>
    isTerm(node) &&
    ((ts.isPropertyAssignment(node.parent) && node.parent.initializer === node) ||
      (ts.isJsxExpression(node.parent) && ts.isJsxAttribute(node.parent.parent)))

  const edge = (text) => [/^\s*/.exec(text)[0], /\s*$/.exec(text)[0]]
  const inTemplate = (text) => text.replace(/[\\`]|\$\{/g, '\\$&')
  const write = (node) => {
    const text = words.get(node)
    if (text === undefined) return isLabel(node) ? capital(node.getText(file)) : copy(node)
    if (ts.isJsxText(node)) {
      const [before, after] = edge(node.text)
      return before + text.replace(/[{}<>]/g, (sign) => `{'${sign}'}`) + after
    }
    if (ts.isTemplateExpression(node)) {
      const spans = node.templateSpans
      const [before] = edge(node.head.text)
      const [, after] = edge(spans[spans.length - 1].literal.text)
      const body = text.split(/(\{\d+\})/).map((part) => {
        const span = /^\{\d+\}$/.test(part) && spans[Number(part.slice(1, -1))]
        if (!span) return inTemplate(part)
        const starts = !/\p{L}|\d/u.test(text.slice(0, text.indexOf(part)))
        const value =
          starts && isTerm(span.expression)
            ? capital(span.expression.getText(file))
            : write(span.expression)
        return `\${${value}}`
      })
      return '`' + inTemplate(before) + body.join('') + inTemplate(after) + '`'
    }
    const [before, after] = edge(node.text)
    const literal = JSON.stringify(before + text + after)
    return ts.isJsxAttribute(node.parent) ? `{${literal}}` : literal
  }
  const copy = (node) => {
    // Its leading space is text, not trivia.
    if (ts.isJsxText(node)) return source.slice(node.pos, node.end)
    let out = ''
    let at = node.getStart(file)
    const startOf = (child) => (ts.isJsxText(child) ? child.pos : child.getStart(file))
    ts.forEachChild(node, (child) => {
      if (startOf(child) < at) return
      out += source.slice(at, startOf(child)) + write(child)
      at = child.end
    })
    return out + source.slice(at, node.end)
  }
  return source.slice(0, file.getStart(file)) + copy(file) + source.slice(file.end)
}

/** Small German words that are easily taken for a name in the code. */
const SMALL_WORDS =
  /(^| )(nicht|und|von|vom|ist|sind|waren|wird|seit|für|mit|noch|bereits|ansehen|anzeigen|antworten|bearbeiten|erfassen|platzieren|verlegen|aktualisiert|ausgetreten|bis|alle|am|frei|hat|geht|hilft|helfen|suchen|wohnt|zuletzt|erfolgreich|neue|weitere)([ .]|$)/
const SINGLE_WORDS = new Set(
  `am ab heute gestern unbekannt abgeschlossen offen geplant aktiv bekommen erledigt erforderlich
   gesehen fällig frei bis und`.split(/\s+/),
)

/** Words for a reader, or a name for the machine? JSX text is always words. */
function isWords({ key, node }) {
  if (/=>/.test(key)) return false
  if (key.startsWith('z.B. ')) return true
  if (!/\p{L}{2}/u.test(key.replace(/\{\d+\}|&\w+;/g, ''))) return false
  if (ts.isNewExpression(node.parent) && !/[äöüß]|\b(nicht|Bitte)\b/.test(key)) return false
  if (ts.isJsxText(node) || /[äöüÄÖÜß«»…]/.test(key)) return true
  if (/^[A-Z][a-zäöüß]/.test(key) || SINGLE_WORDS.has(key)) return true
  if (/^\{\d+\}-[A-Z][a-z]+$/.test(key)) return true
  if (/ |\{/.test(key) && SMALL_WORDS.test(key)) return true
  return /[a-z]{3}/.test(key) && / /.test(key) && !/^[a-z0-9:/[\]_.\-{} ]+$/.test(key)
}

/** The staff texts of the product: German text to the places it stands. */
function staffTexts(root) {
  const found = new Map()
  for (const entry of fs.readdirSync(path.join(root, 'src'), { recursive: true })) {
    const name = path.join('src', entry)
    if (!isStaffSource(`/${name}`)) continue
    const { file, texts } = textsIn(fs.readFileSync(path.join(root, name), 'utf8'), name)
    for (const text of texts) {
      if (!isWords(text)) continue
      const line = file.getLineAndCharacterOfPosition(text.node.getStart(file)).line + 1
      const places = found.get(text.key)
      if (places) places.push(`${name}:${line}`)
      else found.set(text.key, [`${name}:${line}`])
    }
  }
  return found
}

module.exports = { isStaffSource, staffTexts, textsIn, translate }
