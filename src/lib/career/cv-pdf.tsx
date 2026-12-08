import path from 'node:path'
import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
  type Styles,
} from '@react-pdf/renderer'
import type { ReactNode } from 'react'

/** One react-pdf style object (the package names the map, not the entry). */
type Style = Styles[string]
import { textDirection, type CvModel, type CvSection } from './cv-model'
import { PRINT_COLORS } from './print-tokens'

/**
 * The CV as a PDF. Layout only — what goes on the page is `buildCvModel`.
 *
 * Swiss-style: name large, contact in one quiet line, photo top-right when
 * the client chose one, then sections with a period column on the left. The
 * colours are print colours (`print-tokens.ts`), not the app's theme tokens.
 */

const { ink: INK, muted: MUTED, rule: RULE } = PRINT_COLORS

/*
 * Fonts: Noto Sans (Latin incl. Turkish/Polish/Croatian, Cyrillic, Greek),
 * Noto Sans Arabic (Arabic, Persian, Dari, Pashto) and Noto Sans Ethiopic
 * (Tigrinya, Amharic) — static TTFs under the SIL OFL (`fonts/OFL.txt`),
 * vendored from notofonts.github.io. Server-only: `next.config.js` traces the
 * folder into the CV route's standalone bundle.
 *
 * The family is a STACK: react-pdf's font substitution walks it per code
 * point and uses the first font that has the glyph, so one line may mix
 * scripts ("Elektriker — الكهربائي") and each run gets its own font. Only the
 * glyphs used are embedded (react-pdf subsets), so the PDF stays small.
 */
const FONT_DIR = path.join(process.cwd(), 'src/lib/career/fonts')
export const CV_FONT_STACK = ['NotoSans', 'NotoSansArabic', 'NotoSansEthiopic']

function registerFonts() {
  const registered = Font.getRegisteredFontFamilies()
  for (const [family, file] of [
    ['NotoSans', 'NotoSans'],
    ['NotoSansArabic', 'NotoSansArabic'],
    ['NotoSansEthiopic', 'NotoSansEthiopic'],
  ] as const) {
    if (registered.includes(family)) continue
    Font.register({
      family,
      fonts: [
        { src: path.join(FONT_DIR, `${file}-Regular.ttf`), fontWeight: 400 },
        { src: path.join(FONT_DIR, `${file}-Bold.ttf`), fontWeight: 700 },
      ],
    })
  }
}
registerFonts()

/**
 * Text that lays itself out right-to-left when its first strong letter is
 * RTL (Arabic). react-pdf runs the Unicode bidi algorithm inside the line;
 * `direction` sets the paragraph level and the default alignment.
 */
function P({ style, children }: { style?: Style; children: ReactNode }) {
  const text = typeof children === 'string' ? children : ''
  const rtl = textDirection(text) === 'rtl'
  return (
    <Text style={rtl ? { ...style, direction: 'rtl', textAlign: 'right' } : style}>{children}</Text>
  )
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 48,
    paddingHorizontal: 52,
    fontFamily: CV_FONT_STACK,
    fontSize: 10,
    lineHeight: 1.4,
    color: INK,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  headerText: { flexGrow: 1, flexShrink: 1, paddingRight: 16 },
  name: { fontWeight: 700, fontSize: 22, marginBottom: 4 },
  headline: { fontSize: 12, marginBottom: 6 },
  contact: { fontSize: 9.5, color: MUTED },
  photo: { width: 84, height: 84, objectFit: 'cover' },
  section: { marginTop: 14 },
  sectionTitle: {
    fontWeight: 700,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingBottom: 3,
    marginBottom: 6,
    borderBottomWidth: 0.75,
    borderBottomColor: RULE,
  },
  entry: { flexDirection: 'row', marginBottom: 7 },
  period: { width: 110, color: MUTED, fontSize: 9.5 },
  entryBody: { flexGrow: 1, flexShrink: 1 },
  entryTitle: { fontWeight: 700 },
  entrySub: { color: MUTED },
  row: { flexDirection: 'row', marginBottom: 3 },
  rowLabel: { width: 110 },
})

function SectionView({ section }: { section: CvSection }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} minPresenceAhead={40}>
        {section.title}
      </Text>
      {section.text ? <P>{section.text}</P> : null}
      {section.entries?.map((entry, index) => (
        <View key={index} style={styles.entry} wrap={false}>
          <Text style={styles.period}>{entry.period ?? ''}</Text>
          <View style={styles.entryBody}>
            <P style={styles.entryTitle}>{entry.title}</P>
            {entry.subtitle ? <P style={styles.entrySub}>{entry.subtitle}</P> : null}
            {entry.note ? <P style={styles.entrySub}>{entry.note}</P> : null}
            {entry.description ? <P>{entry.description}</P> : null}
          </View>
        </View>
      ))}
      {section.rows?.map((row, index) => (
        <View key={index} style={styles.row}>
          <Text style={styles.rowLabel}>{row.label}</Text>
          <P>{row.value}</P>
        </View>
      ))}
    </View>
  )
}

export function CvPdfDocument({
  model,
  photo,
}: {
  model: CvModel
  photo: { data: Buffer; format: 'jpg' | 'png' } | null
}) {
  return (
    <Document title={`${model.documentTitle} ${model.name}`} language={model.language}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <P style={styles.name}>{model.name}</P>
            {model.headline ? <P style={styles.headline}>{model.headline}</P> : null}
            {model.contact.length > 0 ? (
              <Text style={styles.contact}>{model.contact.join('  ·  ')}</Text>
            ) : null}
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image, not an HTML img */}
          {model.photo && photo ? <Image style={styles.photo} src={photo} /> : null}
        </View>
        {model.sections.map((section) => (
          <SectionView key={section.id} section={section} />
        ))}
      </Page>
    </Document>
  )
}

export async function renderCvPdf(
  model: CvModel,
  photo: { data: Buffer; format: 'jpg' | 'png' } | null,
): Promise<Buffer> {
  return renderToBuffer(<CvPdfDocument model={model} photo={photo} />)
}
