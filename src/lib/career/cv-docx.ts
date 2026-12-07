import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import type { CvModel, CvSection } from './cv-model'
import { fitWithin, imageSize } from './image-size'

/**
 * The CV as a Word file — the same model as the PDF, laid out for editing.
 *
 * Word is offered because a CV is a living document: a coach or employer
 * often asks for a change, and a client must be able to make it without us.
 * Fonts come from the reader's Word, so every script renders here, which the
 * PDF's built-in font cannot promise.
 */

const FONT = 'Arial'
const MUTED = '555555'
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
}

function run(text: string, options: { bold?: boolean; size?: number; muted?: boolean } = {}) {
  return new TextRun({
    text,
    font: FONT,
    bold: options.bold,
    size: options.size ?? 20,
    color: options.muted ? MUTED : undefined,
  })
}

function sectionHeading(title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 280, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC', space: 2 } },
    children: [run(title.toLocaleUpperCase(), { bold: true, size: 22 })],
  })
}

/** Two columns without borders: the period (or label) left, the content right. */
function twoColumns(rows: { left: string; right: Paragraph[] }[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: rows.map(
      (row) =>
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: 24, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: [new Paragraph({ children: [run(row.left, { muted: true, size: 19 })] })],
            }),
            new TableCell({
              width: { size: 76, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: row.right,
            }),
          ],
        }),
    ),
  })
}

function sectionBlocks(section: CvSection): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [sectionHeading(section.title)]
  if (section.text) blocks.push(new Paragraph({ children: [run(section.text)] }))
  if (section.entries?.length) {
    blocks.push(
      twoColumns(
        section.entries.map((entry) => ({
          left: entry.period ?? '',
          right: [
            new Paragraph({ children: [run(entry.title, { bold: true })] }),
            ...[entry.subtitle, entry.note]
              .filter((line): line is string => Boolean(line))
              .map((line) => new Paragraph({ children: [run(line, { muted: true })] })),
            ...(entry.description ? [new Paragraph({ children: [run(entry.description)] })] : []),
            new Paragraph({ spacing: { after: 80 }, children: [] }),
          ],
        })),
      ),
    )
  }
  if (section.rows?.length) {
    blocks.push(
      twoColumns(
        section.rows.map((row) => ({
          left: row.label,
          right: [new Paragraph({ children: [run(row.value)] })],
        })),
      ),
    )
  }
  return blocks
}

export function buildCvDocx(
  model: CvModel,
  photo: { data: Buffer; format: 'jpg' | 'png' } | null,
): Document {
  const header: Paragraph[] = [
    new Paragraph({ children: [run(model.name, { bold: true, size: 40 })] }),
  ]
  if (model.headline) header.push(new Paragraph({ children: [run(model.headline, { size: 24 })] }))
  if (model.contact.length > 0) {
    header.push(new Paragraph({ children: [run(model.contact.join('  ·  '), { muted: true })] }))
  }

  const top =
    model.photo && photo
      ? [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 78, type: WidthType.PERCENTAGE },
                    borders: NO_BORDERS,
                    children: header,
                  }),
                  new TableCell({
                    width: { size: 22, type: WidthType.PERCENTAGE },
                    borders: NO_BORDERS,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.RIGHT,
                        children: [
                          new ImageRun({
                            type: photo.format,
                            data: photo.data,
                            transformation: fitWithin(imageSize(photo.data), 110),
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ]
      : header

  return new Document({
    title: `${model.documentTitle} ${model.name}`,
    sections: [
      {
        properties: {
          page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } },
        },
        children: [...top, ...model.sections.flatMap(sectionBlocks)],
      },
    ],
  })
}

export async function renderCvDocx(
  model: CvModel,
  photo: { data: Buffer; format: 'jpg' | 'png' } | null,
): Promise<Buffer> {
  return Packer.toBuffer(buildCvDocx(model, photo))
}
