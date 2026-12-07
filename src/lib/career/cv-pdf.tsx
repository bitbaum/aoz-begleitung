import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'
import type { CvModel, CvSection } from './cv-model'

/**
 * The CV as a PDF. Layout only — what goes on the page is `buildCvModel`.
 *
 * Swiss-style: name large, contact in one quiet line, photo top-right when
 * the client chose one, then sections with a period column on the left. The
 * colours are print colours for a document that leaves the product, not the
 * app's theme tokens: a CV is printed and photocopied, so it is black on white.
 */

const INK = '#111111'
const MUTED = '#555555'
const RULE = '#cccccc'

const styles = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 48,
    paddingHorizontal: 52,
    fontFamily: 'Helvetica',
    fontSize: 10,
    lineHeight: 1.4,
    color: INK,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  headerText: { flexGrow: 1, flexShrink: 1, paddingRight: 16 },
  name: { fontFamily: 'Helvetica-Bold', fontSize: 22, marginBottom: 4 },
  headline: { fontSize: 12, marginBottom: 6 },
  contact: { fontSize: 9.5, color: MUTED },
  photo: { width: 84, height: 84, objectFit: 'cover' },
  section: { marginTop: 14 },
  sectionTitle: {
    fontFamily: 'Helvetica-Bold',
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
  entryTitle: { fontFamily: 'Helvetica-Bold' },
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
      {section.text ? <Text>{section.text}</Text> : null}
      {section.entries?.map((entry, index) => (
        <View key={index} style={styles.entry} wrap={false}>
          <Text style={styles.period}>{entry.period ?? ''}</Text>
          <View style={styles.entryBody}>
            <Text style={styles.entryTitle}>{entry.title}</Text>
            {entry.subtitle ? <Text style={styles.entrySub}>{entry.subtitle}</Text> : null}
            {entry.note ? <Text style={styles.entrySub}>{entry.note}</Text> : null}
            {entry.description ? <Text>{entry.description}</Text> : null}
          </View>
        </View>
      ))}
      {section.rows?.map((row, index) => (
        <View key={index} style={styles.row}>
          <Text style={styles.rowLabel}>{row.label}</Text>
          <Text>{row.value}</Text>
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
            <Text style={styles.name}>{model.name}</Text>
            {model.headline ? <Text style={styles.headline}>{model.headline}</Text> : null}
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
