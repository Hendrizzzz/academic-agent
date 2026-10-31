import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateDocx } from '../../apps/agent/src/artifacts/docx.ts';

const good = '## Context\n\nA short paragraph with a citation [@ref-a].\n';

test('malformed-markdown-rejected', async () => {
  const cases: [string, string, RegExp][] = [
    ['raw html', '## Context\n\n<script>alert(1)</script>\n', /RAW_HTML/],
    ['ragged table', '## Context\n\n| a | b |\n| --- | --- |\n| 1 |\n', /MALFORMED_TABLE/],
    ['missing separator', '## Context\n\n| a | b |\n| 1 | 2 |\n', /MALFORMED_TABLE/],
    ['empty table body', '## Context\n\n| a | b |\n| --- | --- |\n', /MALFORMED_TABLE/],
    ['inline emphasis', '## Context\n\nThis is **bold** text.\n', /UNSUPPORTED_MARKDOWN/],
    ['image', '## Context\n\n![alt](x.png)\n', /UNSUPPORTED_MARKDOWN/],
    ['link', '## Context\n\nSee https://example.test now.\n', /UNSUPPORTED_MARKDOWN/],
    ['no heading', 'Just a paragraph.\n', /MISSING_SECTION_HEADING/],
    ['duplicate section', '## A\n\nx\n\n## A\n\ny\n', /DUPLICATE_SECTION/],
    ['empty', '', /INVALID_CONTENT_ENCODING/],
  ];
  for (const [name, markdown, code] of cases)
    await assert.rejects(generateDocx({ markdown, title: 'T' }), code, name);
  // Unknown citations are not silently dropped.
  await assert.rejects(
    generateDocx({ markdown: good, title: 'T', references: [{ id: 'other', title: 'Other' }] }),
    /UNKNOWN_CITATION/,
  );
  const ok = await generateDocx({ markdown: good, title: 'T', references: [{ id: 'ref-a', title: 'Ref A' }] });
  assert.ok(ok.docx.length > 1000);
});

// ---- renderer cases (LibreOffice is a detected prerequisite, never bundled) ----
import { mkdtempSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { discoverRenderer, renderDocxToPdf, renderArguments, rendererCandidates } from '../../apps/agent/src/artifacts/render.ts';

let renderer: ReturnType<typeof discoverRenderer> | undefined;
try {
  renderer = discoverRenderer();
} catch {
  renderer = undefined;
}
const needsRenderer = renderer ? {} : { skip: 'RENDERER_UNAVAILABLE: LibreOffice not detected on this machine' };

function workDirectory() {
  return mkdtempSync(join(tmpdir(), 'academic-render-'));
}

function renderProcesses(marker: string): string {
  const script = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${marker}*' } | ForEach-Object { $_.ProcessId }`;
  return spawnSync(
    join(process.env.SystemRoot!, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { encoding: 'utf8', windowsHide: true, timeout: 30000 },
  ).stdout.trim();
}

test('renderer-discovery-uses-absolute-soffice-paths-only', () => {
  assert.throws(() => discoverRenderer(undefined, []), /RENDERER_UNAVAILABLE/);
  assert.throws(() => discoverRenderer(undefined, [process.execPath, 'soffice.exe']), /RENDERER_UNAVAILABLE/);
  assert.equal(rendererCandidates(join(tmpdir(), 'custom', 'soffice.exe'))[0], join(tmpdir(), 'custom', 'soffice.exe'));
});

test('renderer-profile-isolated', needsRenderer, async () => {
  const directory = workDirectory();
  try {
    const { docx } = await generateDocx({ markdown: good, title: 'T', references: [{ id: 'ref-a', title: 'Ref A' }] });
    const [first, second] = await Promise.all([
      renderDocxToPdf({ docx, workDirectory: directory }),
      renderDocxToPdf({ docx, workDirectory: directory }),
    ]);
    for (const result of [first, second]) {
      assert.equal(result.pdf.subarray(0, 5).toString(), '%PDF-');
      assert.match(result.profileUrl, /^file:\/\/\/.+\/profile$/);
      assert.ok(result.profileUrl.startsWith(pathToFileURL(directory).href + '/render-'));
    }
    assert.notEqual(first.profileUrl, second.profileUrl);
    assert.notEqual(first.runDirectory, second.runDirectory);
    // The per-run profile is removed and nothing is left running from these renders.
    assert.equal(existsSync(join(first.runDirectory, 'profile')), false);
    assert.equal(renderProcesses(basename(directory)), '');
    const args = renderArguments(first.profileUrl, 'out', 'in.docx');
    assert.ok(args[0].startsWith('-env:UserInstallation=file:///'));
    assert.ok(args.includes('--headless') && args.includes('--norestore'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('render-timeout-kills-the-whole-renderer-tree', needsRenderer, async () => {
  const directory = workDirectory();
  try {
    const { docx } = await generateDocx({ markdown: good, title: 'T', references: [{ id: 'ref-a', title: 'Ref A' }] });
    await assert.rejects(renderDocxToPdf({ docx, workDirectory: directory, timeoutMs: 300 }), /RENDER_TIMEOUT/);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal(renderProcesses(basename(directory)), '');
    void readdirSync;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

// ---- render validation (Readiness Policy v1 mandatory deterministic checks) ----
import { readFileSync } from 'node:fs';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  PageBreak,
} from 'docx';
import { inspectDocx, validateRender } from '../../apps/agent/src/artifacts/validate.ts';

const fixtureDirectory = new URL('../fixtures/assignments/report/', import.meta.url);
const fixtureMarkdown = readFileSync(new URL('expected-content.md', fixtureDirectory), 'utf8');
const fixtureReferences = (
  JSON.parse(readFileSync(new URL('references.json', fixtureDirectory), 'utf8')) as {
    references: { id: string; title: string }[];
  }
).references;

test('required-table-cells-survive-render', needsRenderer, async () => {
  const directory = workDirectory();
  try {
    const generated = await generateDocx({
      markdown: fixtureMarkdown,
      title: 'Format comparison',
      references: fixtureReferences,
    });
    assert.equal(generated.manifest.tables.length, 1);
    assert.equal(generated.manifest.tables[0].rows.length, 4);
    const rendered = await renderDocxToPdf({ docx: generated.docx, workDirectory: directory });
    const report = await validateRender({ manifest: generated.manifest, docx: generated.docx, pdf: rendered.pdf });
    assert.deepEqual(
      report.checks.filter((check) => check.status !== 'PASS'),
      [],
    );
    assert.equal(report.mandatory, 'PASS');
    assert.ok(report.pages >= 2);
    const cells = report.checks.filter((check) => check.id.startsWith('render-cell:'));
    assert.equal(cells.length, 15); // 5 rows x 3 columns, each located in the render
    assert.ok(report.checks.some((check) => check.id.startsWith('row-not-split:')));
    // Visual review is disclosed, never counted as a pass.
    assert.equal(report.visual.status, 'UNKNOWN');
    // Editing path: the same package reopens structurally and keeps the cells verbatim.
    const reopened = inspectDocx(generated.docx);
    assert.deepEqual(reopened.tables[0][0], generated.manifest.tables[0].headers);
    // A cell missing from the render (tampered expectation) is a located FAIL, not a pass.
    const tampered = {
      ...generated.manifest,
      tables: [
        {
          ...generated.manifest.tables[0],
          rows: [
            ['Essential words', 'Choose when verbal content carries meaning', 'MISSING CELL'],
            ...generated.manifest.tables[0].rows.slice(1),
          ],
        },
      ],
    };
    const bad = await validateRender({ manifest: tampered, docx: generated.docx, pdf: rendered.pdf });
    assert.equal(bad.mandatory, 'FAIL');
    assert.ok(bad.checks.some((check) => check.status === 'FAIL' && check.location === 'table 1 row 2 column 3'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('unicode-and-corrupt-packages-are-handled', needsRenderer, async () => {
  const directory = workDirectory();
  try {
    const markdown = '## Résumé 研究\n\nÉtude de naïveté — café ☕ and Ωmega.\n';
    const generated = await generateDocx({ markdown, title: 'Unicode', references: [] });
    const rendered = await renderDocxToPdf({ docx: generated.docx, workDirectory: directory });
    const report = await validateRender({ manifest: generated.manifest, docx: generated.docx, pdf: rendered.pdf });
    assert.equal(report.checks.find((check) => check.id.startsWith('docx-section:'))?.status, 'PASS');
    // Corrupt and empty packages are visible FAILs, never silently skipped.
    for (const docx of [Buffer.alloc(0), Buffer.from('not a zip at all, definitely'), generated.docx.subarray(0, 200)]) {
      const bad = await validateRender({ manifest: generated.manifest, docx, pdf: rendered.pdf });
      assert.equal(bad.mandatory, 'FAIL');
      assert.equal(bad.checks.find((check) => check.id === 'docx-opens')?.status, 'FAIL');
    }
    const garbage = await validateRender({
      manifest: generated.manifest,
      docx: generated.docx,
      pdf: Buffer.from('%PDF-broken'),
    });
    assert.equal(garbage.checks.find((check) => check.id === 'all-pages-render')?.status, 'FAIL');
    assert.equal(garbage.mandatory, 'FAIL');
    // LibreOffice happily renders unknown bytes as plain text; the package check must still fail.
    const notDocx = Buffer.from('not a docx');
    const fake = await renderDocxToPdf({ docx: notDocx, workDirectory: directory, timeoutMs: 90000 });
    const fakeReport = await validateRender({ manifest: generated.manifest, docx: notDocx, pdf: fake.pdf });
    assert.equal(fakeReport.checks.find((check) => check.id === 'docx-opens')?.status, 'FAIL');
    assert.equal(fakeReport.mandatory, 'FAIL');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('overflow-detected', needsRenderer, async () => {
  const directory = workDirectory();
  try {
    const manifest = {
      sections: [{ title: 'Wide', level: 1 }],
      tables: [],
      citations: [],
      paragraphs: [],
      wordCount: 1,
    };
    // A paragraph pulled far left of the margin pushes text past the page edge.
    const wide = new Document({
      sections: [
        {
          children: [
            new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Wide')] }),
            new Paragraph({ indent: { left: -3000 }, children: [new TextRun('Text pushed beyond the page edge')] }),
          ],
        },
      ],
    });
    const docx = Buffer.from(await Packer.toBuffer(wide));
    const rendered = await renderDocxToPdf({ docx, workDirectory: directory });
    const report = await validateRender({ manifest, docx, pdf: rendered.pdf });
    const overflow = report.checks.filter(
      (check) => check.id.startsWith('text-within-page:') && check.status === 'FAIL',
    );
    assert.ok(overflow.length >= 1, JSON.stringify(report.textBounds));
    assert.equal(report.mandatory, 'FAIL');
    // The same validator accepts ordinary generated content.
    const normal = await generateDocx({ markdown: good, title: 'T', references: [{ id: 'ref-a', title: 'Ref A' }] });
    const normalPdf = (await renderDocxToPdf({ docx: normal.docx, workDirectory: directory })).pdf;
    const ok = await validateRender({ manifest: normal.manifest, docx: normal.docx, pdf: normalPdf });
    assert.equal(
      ok.checks.filter((check) => check.id.startsWith('text-within-page:')).every((check) => check.status === 'PASS'),
      true,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('unintended-blank-page-is-a-failed-check', needsRenderer, async () => {
  const directory = workDirectory();
  try {
    const manifest = { sections: [{ title: 'Start', level: 1 }], tables: [], citations: [], paragraphs: [], wordCount: 1 };
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Start')] }),
            new Paragraph({ children: [new PageBreak()] }),
            new Paragraph({ children: [new PageBreak()] }),
            new Paragraph('Last page text'),
          ],
        },
      ],
    });
    const docx = Buffer.from(await Packer.toBuffer(doc));
    const rendered = await renderDocxToPdf({ docx, workDirectory: directory });
    const report = await validateRender({ manifest, docx, pdf: rendered.pdf });
    assert.ok(report.pages >= 3);
    assert.ok(report.checks.some((check) => check.id.startsWith('page-not-blank:') && check.status === 'FAIL'));
    assert.equal(report.mandatory, 'FAIL');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

// ---- machine-wide render slots ----
import { mkdirSync } from 'node:fs';

test('machine-render-slots-bound-concurrency-and-reclaim-dead-owners', async () => {
  const directory = workDirectory();
  const slots = join(directory, 'slots');
  const missing = { path: join(directory, 'absent', 'soffice.exe'), version: '0.0.0' };
  const { docx } = await generateDocx({ markdown: good, title: 'T', references: [{ id: 'ref-a', title: 'Ref A' }] });
  try {
    // Every slot is held by a live owner (this process): the render queues, then reports RENDER_BUSY.
    for (const index of [0, 1]) {
      mkdirSync(join(slots, 'slot-' + index), { recursive: true });
      writeFileSync(join(slots, 'slot-' + index, 'owner'), String(process.pid));
    }
    await assert.rejects(
      renderDocxToPdf({ docx, workDirectory: directory, renderer: missing, slotDirectory: slots, queueTimeoutMs: 600 }),
      /RENDER_BUSY/,
    );
    // Slots whose owner process is gone are reclaimed: the render reaches the (absent) renderer.
    const dead = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
    for (const index of [0, 1]) writeFileSync(join(slots, 'slot-' + index, 'owner'), dead.stdout);
    await assert.rejects(
      renderDocxToPdf({ docx, workDirectory: directory, renderer: missing, slotDirectory: slots, queueTimeoutMs: 5000 }),
      /RENDER_FAILED/,
    );
    // The slot is released after the run.
    assert.deepEqual(readdirSync(slots), []);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
