import { strFromU8, unzipSync } from 'fflate'

/**
 * The text of a CV file, for the AI helper. PDF (text layer only — a scan has
 * none, and the portal then asks the client to paste the text) and Word
 * (.docx). The old binary .doc format has no reliable reader here; the client
 * is asked to paste instead, which is honest and costs them one step.
 */

export type CvTextResult = { ok: true; text: string } | { ok: false; code: 'unreadableFile' }

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export async function extractCvText(bytes: Uint8Array, mimeType: string): Promise<CvTextResult> {
  try {
    const text =
      mimeType === 'application/pdf'
        ? await pdfText(bytes)
        : mimeType === DOCX
          ? docxText(bytes)
          : ''
    return text.trim().length >= 20 ? { ok: true, text } : { ok: false, code: 'unreadableFile' }
  } catch {
    return { ok: false, code: 'unreadableFile' }
  }
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  // Loaded on demand: PDF.js is large and only this route needs it.
  const { extractText, getDocumentProxy } = await import('unpdf')
  const pdf = await getDocumentProxy(new Uint8Array(bytes))
  const { text } = await extractText(pdf, { mergePages: true })
  return text
}

/** Paragraphs of a .docx, one per line. Pure, so it is tested without a file. */
export function docxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, { filter: (file) => file.name === 'word/document.xml' })
  const xml = files['word/document.xml']
  if (!xml) return ''
  return documentXmlText(strFromU8(xml))
}

export function documentXmlText(xml: string): string {
  return xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
