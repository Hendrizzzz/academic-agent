import { createHash } from 'node:crypto';

export type InlineNode = { type: 'text'; value: string } | { type: 'citation'; id: string };
export type MarkdownNode =
  | { type: 'heading'; level: number; title: string; line: number }
  | { type: 'paragraph'; children: InlineNode[]; line: number }
  | { type: 'list'; ordered: boolean; start: number; items: InlineNode[][]; line: number }
  | {
      type: 'table';
      headers: InlineNode[][];
      rows: InlineNode[][][];
      alignment: ('left' | 'center' | 'right' | null)[];
      line: number;
    };

export interface MarkdownSection {
  title: string;
  level: number;
  startByte: number;
  endByteExclusive: number;
  contentHash: string;
  nodes: MarkdownNode[];
}

export interface MarkdownDocument {
  nodes: MarkdownNode[];
  sections: MarkdownSection[];
  citationIds: string[];
  wordCount: number;
}

function fail(message: string, line: number): never {
  throw Object.assign(new Error(message), { line, column: 1 });
}

// This is the CandidateContent grammar, not a permissive Markdown renderer.
// Every node is explicit; unsupported constructs never disappear during export.
function inline(text: string, line: number, citations: Set<string>): InlineNode[] {
  if (/<(?:[A-Za-z!/]|\?)/.test(text)) fail('RAW_HTML', line);
  const plain = text.replace(/\[@[A-Za-z0-9_-]{1,96}\]/g, '');
  if (/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/u.test(plain)) fail('UNSUPPORTED_MARKDOWN', line);
  if (
    /[`*~\\]|!\[|\]\(|\b(?:file|javascript|vbscript|data):|&(?:#[xX]?[A-Fa-f0-9]+|[A-Za-z]+);/i.test(
      text,
    ) ||
    /^ {0,3}\[[^\]]+\]:/.test(text) ||
    /\b(?:(?:https?|ftp):\/\/|www\.)|\b[^\s@]+@[^\s@]+\.[A-Za-z]/i.test(text)
  ) {
    fail('UNSUPPORTED_MARKDOWN', line);
  }
  const nodes: InlineNode[] = [];
  let offset = 0;
  for (const match of text.matchAll(/\[@([A-Za-z0-9_-]{1,96})\]/g)) {
    const before = text.slice(offset, match.index);
    if (/[\[\]]/.test(before)) fail('UNSUPPORTED_MARKDOWN', line);
    if (before) nodes.push({ type: 'text', value: before });
    nodes.push({ type: 'citation', id: match[1] });
    citations.add(match[1]);
    offset = match.index! + match[0].length;
  }
  const after = text.slice(offset);
  if (/[\[\]]/.test(after)) fail('UNSUPPORTED_MARKDOWN', line);
  if (after) nodes.push({ type: 'text', value: after });
  return nodes;
}

function textOf(nodes: InlineNode[]): string {
  return nodes.map((node) => (node.type === 'text' ? node.value : '')).join('');
}

function cells(line: string, number: number): string[] {
  if (!line.startsWith('|') || !line.endsWith('|')) fail('MALFORMED_TABLE', number);
  const values = line
    .slice(1, -1)
    .split('|')
    .map((value) => value.trim());
  if (values.length < 1 || values.some((value) => value.length === 0))
    fail('MALFORMED_TABLE', number);
  return values;
}

export function parseContentMarkdown(content: string): MarkdownDocument {
  if (
    typeof content !== 'string' ||
    content.length === 0 ||
    Buffer.from(content).toString('utf8') !== content
  ) {
    fail('INVALID_CONTENT_ENCODING', 1);
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|\r(?!\n)/.test(content)) fail('UNSUPPORTED_MARKDOWN', 1);
  const rawLines = content.split('\n');
  const lines = rawLines.map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
  const offsets: number[] = [];
  let offset = 0;
  for (let index = 0; index < rawLines.length; index++) {
    offsets.push(offset);
    offset += rawLines[index].length + (index + 1 < rawLines.length ? 1 : 0);
  }
  const nodes: MarkdownNode[] = [];
  const sections: MarkdownSection[] = [];
  const citations = new Set<string>(),
    titles = new Set<string>();
  let sectionStart = 0,
    current: MarkdownSection | undefined;
  let paragraph: string[] = [],
    paragraphLine = 0;
  const append = (node: MarkdownNode) => {
    if (!current) fail('MISSING_SECTION_HEADING', node.line);
    nodes.push(node);
    current.nodes.push(node);
  };
  const flushParagraph = () => {
    if (paragraph.length)
      append({
        type: 'paragraph',
        children: inline(paragraph.join(' '), paragraphLine, citations),
        line: paragraphLine,
      });
    paragraph = [];
  };
  const finishSection = (end: number) => {
    if (!current) return;
    const bytes = Buffer.from(content.slice(sectionStart, end));
    current.endByteExclusive = Buffer.byteLength(content.slice(0, end));
    current.contentHash = createHash('sha256').update(bytes).digest('hex');
  };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index],
      number = index + 1;
    if (/<(?:[A-Za-z!/]|\?)/.test(line)) fail('RAW_HTML', number);
    if (line.trim() === '') {
      flushParagraph();
      continue;
    }
    const heading = /^(#{1,3}) (.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      finishSection(offsets[index]);
      const title = heading[2].trim().normalize('NFC');
      if (/\s#+$/.test(title)) fail('UNSUPPORTED_MARKDOWN', number);
      inline(title, number, citations);
      const identity = title.toLowerCase();
      if (titles.has(identity)) fail('DUPLICATE_SECTION', number);
      titles.add(identity);
      sectionStart = offsets[index];
      current = {
        title,
        level: heading[1].length,
        startByte: Buffer.byteLength(content.slice(0, sectionStart)),
        endByteExclusive: 0,
        contentHash: '',
        nodes: [],
      };
      sections.push(current);
      append({ type: 'heading', level: current.level, title, line: number });
      continue;
    }
    if (
      /^ {0,3}#{1,6}(?:\s|$)/.test(line) ||
      /^ {0,3}-+\s*$/.test(line) ||
      /^\s*(?:#{4,}|>|```|~~~|:::)|^(?:[-*_]\s*){3,}$|^\s*=+\s*$|^\t|^ {4}/.test(line) ||
      / {2,}$/.test(line)
    ) {
      fail('UNSUPPORTED_MARKDOWN', number);
    }
    if (line.startsWith('|')) {
      flushParagraph();
      const header = cells(line, number);
      const separator = cells(lines[index + 1] ?? '', number + 1);
      if (header.length !== separator.length || separator.some((cell) => !/^:?-{3,}:?$/.test(cell)))
        fail('MALFORMED_TABLE', number + 1);
      const rows: InlineNode[][][] = [];
      let cursor = index + 2;
      while (cursor < lines.length && lines[cursor].startsWith('|')) {
        const row = cells(lines[cursor], cursor + 1);
        if (row.length !== header.length || row.every((cell) => /^:?-{3,}:?$/.test(cell)))
          fail('MALFORMED_TABLE', cursor + 1);
        rows.push(row.map((cell) => inline(cell, cursor + 1, citations)));
        cursor++;
      }
      if (rows.length === 0) fail('MALFORMED_TABLE', number + 2);
      if (cursor < lines.length && lines[cursor].trim() !== '') fail('MALFORMED_TABLE', cursor + 1);
      append({
        type: 'table',
        headers: header.map((cell) => inline(cell, number, citations)),
        rows,
        alignment: separator.map((cell) =>
          cell.startsWith(':') && cell.endsWith(':')
            ? 'center'
            : cell.startsWith(':')
              ? 'left'
              : cell.endsWith(':')
                ? 'right'
                : null,
        ),
        line: number,
      });
      index = cursor - 1;
      continue;
    }
    const list = /^(?:([-+*]) |(\d+)\. )(.+)$/.exec(line);
    if (list) {
      if (paragraph.length > 0 && list[2] && list[2] !== '1') fail('UNSUPPORTED_MARKDOWN', number);
      flushParagraph();
      const ordered = Boolean(list[2]),
        start = ordered ? Number(list[2]) : 1;
      if (!Number.isSafeInteger(start) || start < 0 || (ordered && list[2].length > 9))
        fail('UNSUPPORTED_MARKDOWN', number);
      const items: InlineNode[][] = [];
      let cursor = index;
      while (cursor < lines.length) {
        const item = /^(?:([-+*]) |(\d+)\. )(.+)$/.exec(lines[cursor]);
        if (!item || Boolean(item[2]) !== ordered) break;
        if ((!ordered && item[1] !== list[1]) || (ordered && item[2].length > 9))
          fail('UNSUPPORTED_MARKDOWN', cursor + 1);
        if (ordered && Number(item[2]) !== start + items.length)
          fail('UNSUPPORTED_MARKDOWN', cursor + 1);
        items.push(inline(item[3], cursor + 1, citations));
        cursor++;
      }
      if (
        cursor < lines.length &&
        lines[cursor].trim() !== '' &&
        !/^#{1,3} |^\|/.test(lines[cursor])
      )
        fail('UNSUPPORTED_MARKDOWN', cursor + 1);
      append({ type: 'list', ordered, start, items, line: number });
      index = cursor - 1;
      continue;
    }
    if (/^ {0,3}[-+*](?:\s|$)|^\s*[-=]{3,}\s*$|^ {0,3}\d{1,9}[.)](?:\s|$)|\|/.test(line))
      fail('UNSUPPORTED_MARKDOWN', number);
    if (paragraph.length === 0) paragraphLine = number;
    paragraph.push(line.trim());
  }
  flushParagraph();
  finishSection(content.length);
  if (sections.length === 0) fail('MISSING_SECTION_HEADING', 1);
  const body = nodes.flatMap((node) =>
    node.type === 'paragraph'
      ? [textOf(node.children)]
      : node.type === 'list'
        ? node.items.map(textOf)
        : node.type === 'table'
          ? [...node.headers, ...node.rows.flat()].map(textOf)
          : [],
  );
  const wordCount = body.join(' ').trim().split(/\s+/).filter(Boolean).length;
  return { nodes, sections, citationIds: [...citations], wordCount };
}
