import { inflateRawSync } from 'node:zlib';
import type { DocxManifest } from './docx.ts';

// Deterministic Readiness Policy v1 checks over a candidate DOCX and its rendered PDF.
// Untrusted document content: the package is read with a bounded, read-only ZIP reader
// (no Office automation, nothing executed, macros and external relationships refused).

export type CheckStatus = 'PASS' | 'FAIL' | 'UNKNOWN';
export interface Check {
  readonly id: string;
  readonly status: CheckStatus;
  readonly detail: string;
  readonly location?: string;
}

export interface DocxInspection {
  readonly paragraphs: readonly { style: string | undefined; text: string }[];
  readonly tables: readonly (readonly (readonly string[])[])[];
  readonly entryNames: readonly string[];
}

const LIMITS = { entries: 2000, entryBytes: 20_000_000, totalBytes: 60_000_000 };

function inflate(raw: Buffer, method: number): Buffer {
  if (method === 0) return raw;
  if (method === 8) return inflateRawSync(raw, { maxOutputLength: LIMITS.entryBytes });
  throw new Error('unsupported');
}

export function readEntries(zip: Buffer): Map<string, Buffer> {
  if (!Buffer.isBuffer(zip) || zip.length < 22) throw new Error('DOCX_CORRUPT');
  let end = -1;
  for (let at = zip.length - 22; at >= Math.max(0, zip.length - 22 - 65535); at--)
    if (zip.readUInt32LE(at) === 0x06054b50) {
      end = at;
      break;
    }
  if (end < 0) throw new Error('DOCX_CORRUPT');
  const count = zip.readUInt16LE(end + 10);
  let cursor = zip.readUInt32LE(end + 16);
  if (count === 0xffff || count > LIMITS.entries) throw new Error('DOCX_CORRUPT');
  const entries = new Map<string, Buffer>();
  let total = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > zip.length || zip.readUInt32LE(cursor) !== 0x02014b50) throw new Error('DOCX_CORRUPT');
    const flags = zip.readUInt16LE(cursor + 8);
    const method = zip.readUInt16LE(cursor + 10);
    const compressed = zip.readUInt32LE(cursor + 20);
    const size = zip.readUInt32LE(cursor + 24);
    const nameLength = zip.readUInt16LE(cursor + 28);
    const extraLength = zip.readUInt16LE(cursor + 30);
    const commentLength = zip.readUInt16LE(cursor + 32);
    const local = zip.readUInt32LE(cursor + 42);
    const name = zip.subarray(cursor + 46, cursor + 46 + nameLength).toString('utf8');
    cursor += 46 + nameLength + extraLength + commentLength;
    if (flags & 1) throw new Error('DOCX_CORRUPT');
    if (name.endsWith('/')) continue;
    if (name.includes('\\') || name.startsWith('/') || name.split('/').includes('..') || entries.has(name))
      throw new Error('DOCX_CORRUPT');
    total += size;
    if (size > LIMITS.entryBytes || total > LIMITS.totalBytes) throw new Error('DOCX_CORRUPT');
    if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) throw new Error('DOCX_CORRUPT');
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (start + compressed > zip.length) throw new Error('DOCX_CORRUPT');
    let data: Buffer;
    try {
      data = inflate(zip.subarray(start, start + compressed), method);
    } catch {
      throw new Error('DOCX_CORRUPT');
    }
    if (data.length !== size) throw new Error('DOCX_CORRUPT');
    entries.set(name, data);
  }
  return entries;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decode(text: string): string {
  return text.replace(/&(#x[0-9A-Fa-f]+|#\d+|amp|lt|gt|quot|apos);/g, (_, body: string) =>
    body.startsWith('#x')
      ? String.fromCodePoint(parseInt(body.slice(2), 16))
      : body.startsWith('#')
        ? String.fromCodePoint(Number(body.slice(1)))
        : entities[body],
  );
}

export function paragraphText(xml: string): string {
  return decode(
    [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g)].map((m) => m[1] ?? '\t').join(''),
  );
}

export function inspectDocx(docx: Buffer): DocxInspection {
  const entries = readEntries(docx);
  const document = entries.get('word/document.xml');
  if (!entries.has('[Content_Types].xml') || !document) throw new Error('DOCX_CORRUPT');
  for (const name of entries.keys())
    if (/vbaProject|\.bin$|embeddings\//i.test(name)) throw new Error('DOCX_ACTIVE_CONTENT');
  for (const [name, data] of entries)
    if (name.endsWith('.rels') && /TargetMode="External"/i.test(data.toString('utf8')))
      throw new Error('DOCX_ACTIVE_CONTENT');
  const xml = document.toString('utf8');
  if (!/<w:body[\s>]/.test(xml)) throw new Error('DOCX_CORRUPT');
  const tables: string[][][] = [];
  for (const table of xml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g))
    tables.push(
      [...table[1].matchAll(/<w:tr[\s>][\s\S]*?<\/w:tr>/g)].map((row) =>
        [...row[0].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map((cell) =>
          [...cell[1].matchAll(/<w:p[\s>][\s\S]*?<\/w:p>/g)].map((p) => paragraphText(p[0])).join(' '),
        ),
      ),
    );
  const outsideTables = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, '');
  const paragraphs = [...outsideTables.matchAll(/<w:p[\s>][\s\S]*?<\/w:p>/g)].map((p) => ({
    style: /<w:pStyle w:val="([^"]+)"/.exec(p[0])?.[1],
    text: paragraphText(p[0]),
  }));
  return Object.freeze({ paragraphs, tables, entryNames: [...entries.keys()] });
}

export interface PdfItem {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface PdfPage {
  readonly number: number;
  readonly width: number;
  readonly height: number;
  readonly items: readonly PdfItem[];
}

export async function extractPdf(pdf: Buffer): Promise<{ pages: PdfPage[] }> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loading = pdfjs.getDocument({
    data: new Uint8Array(pdf),
    enableXfa: false,
    useSystemFonts: false,
    verbosity: 0,
  });
  const document = await loading.promise;
  try {
    const pages: PdfPage[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      pages.push({
        number,
        width: viewport.width,
        height: viewport.height,
        items: content.items
          .filter((item: any) => typeof item.str === 'string' && item.str.trim() !== '')
          .map((item: any) => ({
            text: item.str as string,
            x: item.transform[4] as number,
            y: item.transform[5] as number,
            width: item.width as number,
            height: item.height as number,
          })),
      });
      page.cleanup();
    }
    return { pages };
  } finally {
    await loading.destroy();
  }
}

const squash = (text: string) => text.normalize('NFC').replace(/\s+/g, '');

export interface ValidationReport {
  readonly pages: number;
  readonly checks: readonly Check[];
  // PASS only if every deterministic mandatory check passes; any FAIL/UNKNOWN blocks.
  readonly mandatory: CheckStatus;
  readonly textBounds: readonly {
    page: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    width: number;
    height: number;
  }[];
  readonly visual: { readonly status: 'UNKNOWN'; readonly reason: string };
}

const TOLERANCE = 1;

export async function validateRender(input: {
  manifest: DocxManifest;
  docx: Buffer;
  pdf: Buffer;
  wordBand?: { min: number; max: number };
}): Promise<ValidationReport> {
  const checks: Check[] = [];
  const add = (id: string, ok: boolean, detail: string, location?: string) =>
    checks.push({ id, status: ok ? 'PASS' : 'FAIL', detail, ...(location ? { location } : {}) });
  let inspection: DocxInspection | undefined;
  try {
    inspection = inspectDocx(input.docx);
    checks.push({ id: 'docx-opens', status: 'PASS', detail: `${inspection.entryNames.length} package parts` });
  } catch (error) {
    checks.push({ id: 'docx-opens', status: 'FAIL', detail: (error as Error).message });
  }
  let extraction: { pages: PdfPage[] } | undefined;
  try {
    extraction = await extractPdf(input.pdf);
    add('all-pages-render', extraction.pages.length > 0, `${extraction.pages.length} pages extracted`);
  } catch {
    checks.push({ id: 'all-pages-render', status: 'FAIL', detail: 'PDF could not be read' });
  }
  const pages = extraction?.pages ?? [];
  if (inspection) {
    const found = inspection;
    const headings = found.paragraphs.filter((p) => /^Heading\d$/.test(p.style ?? '')).map((p) => p.text);
    for (const section of input.manifest.sections)
      add(`docx-section:${section.title}`, headings.includes(section.title), 'heading present in DOCX', section.title);
    input.manifest.tables.forEach((table, t) => {
      const actual = found.tables[t];
      [table.headers, ...table.rows].forEach((row, r) =>
        row.forEach((cell, c) =>
          add(
            `docx-cell:${t}.${r}.${c}`,
            actual?.[r]?.[c] === cell,
            'table cell present in DOCX',
            `table ${t + 1} row ${r + 1} column ${c + 1}`,
          ),
        ),
      );
    });
  }
  if (pages.length) {
    const pageText = pages.map((page) => squash(page.items.map((item) => item.text).join(' ')));
    const all = pageText.join('');
    for (const section of input.manifest.sections) {
      const at = pageText.findIndex((text) => text.includes(squash(section.title)));
      add(
        `render-section:${section.title}`,
        at >= 0,
        at >= 0 ? `on page ${at + 1}` : 'heading not found in rendered pages',
        section.title,
      );
    }
    input.manifest.tables.forEach((table, t) => {
      // Rows are located in reading order. A row is intact when every cell appears on
      // one page at or after the previous row; ambiguous text elsewhere cannot hide a split.
      let page = 0;
      [table.headers, ...table.rows].forEach((row, r) => {
        const squashed = row.map(squash);
        const together = pageText.findIndex(
          (text, index) => index >= page && squashed.every((cell) => text.includes(cell)),
        );
        const located = squashed.map((cell) =>
          together >= 0 ? together : pageText.findIndex((text, index) => index >= page && text.includes(cell)),
        );
        row.forEach((_, c) =>
          add(
            `render-cell:${t}.${r}.${c}`,
            located[c] >= 0,
            located[c] >= 0 ? `on page ${located[c] + 1}` : 'cell text not found in rendered pages',
            `table ${t + 1} row ${r + 1} column ${c + 1}`,
          ),
        );
        if (located.every((value) => value >= 0)) {
          add(`row-not-split:${t}.${r}`, together >= 0, 'row stays on one page', `table ${t + 1} row ${r + 1}`);
          page = Math.min(...located);
        }
      });
    });
    for (const citation of input.manifest.citations)
      add(
        `render-citation:${citation.number}`,
        all.includes(squash(`[${citation.number}] ${citation.title}`)),
        'reference entry rendered',
        citation.id,
      );
    for (const page of pages) {
      add(`page-not-blank:${page.number}`, page.items.length > 0, 'page has extractable text', `page ${page.number}`);
      const outside = page.items.filter(
        (item) =>
          item.x < -TOLERANCE ||
          item.x + item.width > page.width + TOLERANCE ||
          item.y < -TOLERANCE ||
          item.y + item.height > page.height + TOLERANCE,
      );
      add(
        `text-within-page:${page.number}`,
        outside.length === 0,
        outside.length
          ? `${outside.length} text items outside the page, first: "${outside[0].text.slice(0, 40)}"`
          : 'all text inside page bounds',
        `page ${page.number}`,
      );
    }
  }
  if (input.wordBand)
    add(
      'word-band',
      input.manifest.wordCount >= input.wordBand.min && input.manifest.wordCount <= input.wordBand.max,
      `${input.manifest.wordCount} words (band ${input.wordBand.min}-${input.wordBand.max})`,
    );
  const mandatory: CheckStatus = checks.some((c) => c.status === 'FAIL')
    ? 'FAIL'
    : checks.some((c) => c.status === 'UNKNOWN')
      ? 'UNKNOWN'
      : 'PASS';
  return Object.freeze({
    pages: pages.length,
    checks,
    mandatory,
    textBounds: pages.map((page) => ({
      page: page.number,
      minX: Math.min(...page.items.map((i) => i.x)),
      maxX: Math.max(...page.items.map((i) => i.x + i.width)),
      minY: Math.min(...page.items.map((i) => i.y)),
      maxY: Math.max(...page.items.map((i) => i.y + i.height)),
      width: page.width,
      height: page.height,
    })),
    visual: {
      status: 'UNKNOWN' as const,
      reason: 'No eligible free vision review ran; subjective visual confidence is disclosed UNKNOWN, not a pass',
    },
  });
}
