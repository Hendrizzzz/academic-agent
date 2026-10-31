import { createHash } from 'node:crypto';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { parseContentMarkdown } from '../documents/content-markdown.ts';
import type { InlineNode, MarkdownNode } from '../documents/content-markdown.ts';

// Maps ONLY CandidateContent v1 (the trusted parser's node set) into an editable DOCX.
// Anything the parser rejects is rejected here with the parser's code; nothing is
// silently dropped. Citations become numbered, visible text plus a References list.

export const GENERATOR = Object.freeze({ name: 'docx', version: '9.15.1' });

export interface DocxInput {
  markdown: string;
  title: string;
  references?: readonly { id: string; title: string }[];
}

export interface DocxManifest {
  readonly sections: readonly { title: string; level: number }[];
  readonly tables: readonly { headers: readonly string[]; rows: readonly (readonly string[])[] }[];
  readonly citations: readonly { id: string; number: number; title: string }[];
  readonly paragraphs: readonly string[];
  readonly wordCount: number;
}

export interface DocxResult {
  readonly docx: Buffer;
  readonly sourceHash: string;
  readonly docxHash: string;
  readonly generator: typeof GENERATOR;
  readonly manifest: DocxManifest;
}

const headings = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
const FONT = 'Calibri';

export async function generateDocx(input: DocxInput): Promise<DocxResult> {
  if (typeof input.title !== 'string' || input.title.trim() === '' || input.title.length > 300)
    throw new Error('DOCX_TITLE_INVALID');
  const parsed = parseContentMarkdown(input.markdown);
  const known = new Map((input.references ?? []).map((reference) => [reference.id, reference.title]));
  const numbers = new Map<string, number>();
  for (const id of parsed.citationIds) {
    if (!known.has(id)) throw new Error('UNKNOWN_CITATION');
    numbers.set(id, numbers.size + 1);
  }
  const runs = (nodes: InlineNode[]): TextRun[] =>
    nodes.map((node) =>
      new TextRun({
        text: node.type === 'text' ? node.value : `[${numbers.get(node.id)}]`,
        font: FONT,
      }),
    );
  const plain = (nodes: InlineNode[]): string =>
    nodes.map((node) => (node.type === 'text' ? node.value : `[${numbers.get(node.id)}]`)).join('');

  const children: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: input.title, font: FONT })] }),
  ];
  const orderedLists: { reference: string; start: number }[] = [];
  const paragraphs: string[] = [];
  const tables: { headers: string[]; rows: string[][] }[] = [];
  const cell = (nodes: InlineNode[], header: boolean, align: 'left' | 'center' | 'right' | null) =>
    new TableCell({
      children: [
        new Paragraph({
          alignment:
            align === 'center' ? AlignmentType.CENTER : align === 'right' ? AlignmentType.RIGHT : AlignmentType.LEFT,
          children: header
            ? nodes.map(
                (node) =>
                  new TextRun({
                    text: node.type === 'text' ? node.value : `[${numbers.get(node.id)}]`,
                    font: FONT,
                    bold: true,
                  }),
              )
            : runs(nodes),
        }),
      ],
    });
  for (const node of parsed.nodes as MarkdownNode[]) {
    if (node.type === 'heading') {
      children.push(
        new Paragraph({
          heading: headings[node.level - 1],
          children: [new TextRun({ text: node.title, font: FONT })],
        }),
      );
    } else if (node.type === 'paragraph') {
      paragraphs.push(plain(node.children));
      children.push(new Paragraph({ children: runs(node.children), spacing: { after: 160 } }));
    } else if (node.type === 'list') {
      const reference = `ordered-${orderedLists.length}`;
      if (node.ordered) orderedLists.push({ reference, start: node.start });
      for (const item of node.items) {
        paragraphs.push(plain(item));
        children.push(
          new Paragraph(
            node.ordered
              ? { children: runs(item), numbering: { reference, level: 0 } }
              : { children: runs(item), bullet: { level: 0 } },
          ),
        );
      }
    } else {
      tables.push({
        headers: node.headers.map(plain),
        rows: node.rows.map((row) => row.map(plain)),
      });
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              tableHeader: true,
              cantSplit: true,
              children: node.headers.map((header, index) => cell(header, true, node.alignment[index])),
            }),
            ...node.rows.map(
              (row) =>
                new TableRow({
                  cantSplit: true,
                  children: row.map((value, index) => cell(value, false, node.alignment[index])),
                }),
            ),
          ],
        }),
        new Paragraph({ children: [] }),
      );
    }
  }
  const citations = [...numbers].map(([id, number]) => ({ id, number, title: known.get(id)! }));
  if (citations.length) {
    children.push(
      new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: 'References', font: FONT })] }),
    );
    for (const citation of citations)
      children.push(new Paragraph({ children: [new TextRun({ text: `[${citation.number}] ${citation.title}`, font: FONT })] }));
  }
  const document = new Document({
    creator: 'Academic Agent',
    title: input.title,
    numbering: {
      config: orderedLists.map(({ reference, start }) => ({
        reference,
        levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', start, alignment: AlignmentType.START }],
      })),
    },
    sections: [{ children }],
  });
  const docx = Buffer.from(await Packer.toBuffer(document));
  return Object.freeze({
    docx,
    sourceHash: createHash('sha256').update(input.markdown, 'utf8').digest('hex'),
    docxHash: createHash('sha256').update(docx).digest('hex'),
    generator: GENERATOR,
    manifest: Object.freeze({
      sections: parsed.sections.map(({ title, level }) => ({ title, level })),
      tables,
      citations,
      paragraphs,
      wordCount: parsed.wordCount,
    }),
  });
}
