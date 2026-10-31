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
import { mkdtempSync, existsSync, readdirSync, rmSync } from 'node:fs';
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
