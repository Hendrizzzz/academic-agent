import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentType } from 'react';
import type { CriterionView, FolioView } from '../../apps/desktop/src/model.ts';

interface FolioProps {
  folio: FolioView;
  previewSrc: (string | undefined)[];
  onOpenFile: (artifactId: string) => void;
  onRevision: (notes: string) => void;
  onPause: () => void;
  onResume: () => void;
  onAbort: () => void;
  notice?: string | undefined;
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const folioTsxPath = resolve(repoRoot, 'apps/desktop/src/Folio.tsx');
const folioCssPath = resolve(repoRoot, 'apps/desktop/src/Folio.css');
test('desktop loads the stylesheet emitted by the renderer bundle', () => {
  const html = readFileSync(resolve(repoRoot, 'apps/desktop/src/index.html'), 'utf8');
  assert.match(html, /<link rel="stylesheet" href="renderer\.css"/);
});
const require = createRequire(import.meta.url);

// Bundle Folio.tsx in-memory for Node SSR testing while ignoring CSS side-effect imports
// and resolving React to the same local package instance used by react-dom/server.
async function loadFolioComponent(): Promise<ComponentType<FolioProps>> {
  const reactPackages = new Set(['react', 'react/jsx-runtime', 'react/jsx-dev-runtime']);
  const result = await build({
    entryPoints: [folioTsxPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    loader: { '.css': 'empty' },
    plugins: [
      {
        name: 'resolve-local-react-urls',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^react(\/.*)?$/ }, (args) => {
            if (!reactPackages.has(args.path)) return undefined;
            return { path: pathToFileURL(require.resolve(args.path)).href, external: true };
          });
        },
      },
    ],
  });
  const code = result.outputFiles[0]!.text;
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  const mod = (await import(moduleUrl)) as { Folio: ComponentType<FolioProps> };
  return mod.Folio;
}

function noop() {}

function preparedFolio(overrides: Partial<FolioView> = {}): FolioView {
  const criteria: CriterionView[] = [
    { id: 'R_TOPIC', mandatory: true, status: 'PASS', reason: 'Addresses the prompt.', located: 1 },
    { id: 'R_STRUCTURE', mandatory: true, status: 'PASS', reason: 'All sections present.', located: 1 },
  ];
  return {
    work: {
      workId: 'work-1',
      state: 'PREPARED_PRIVATE',
      reason: null,
      nextAction: null,
      requirementRevisionId: 'synthetic-report-v1',
      recordVersion: 3,
    },
    revision: null,
    artifact: {
      artifactId: '11111111-1111-4111-8111-111111111111',
      readiness: 'PREPARED_PRIVATE',
      sha256: 'a'.repeat(64),
      parentArtifactId: null,
      previewPages: 2,
      report: {
        mandatory: 'PASS',
        unresolved: [],
        limitations: ['Visual confidence: UNKNOWN (no vision check ran).'],
        visual: { status: 'UNKNOWN', reason: 'No vision model configured.' },
        criteria,
        checks: { pass: 5, fail: 0, unknown: 0 },
        brief: 'Prepared privately with known visual limitation.',
      },
    },
    ...overrides,
  };
}

function problemFolio(): FolioView {
  return preparedFolio({
    work: {
      workId: 'work-2',
      state: 'DRAFT_INCOMPLETE',
      reason: 'Mandatory checks failed.',
      nextAction: 'REVISE_DRAFT',
      requirementRevisionId: 'synthetic-report-v2',
      recordVersion: 4,
    },
    artifact: {
      artifactId: '22222222-2222-4222-8222-222222222222',
      readiness: 'DRAFT_INCOMPLETE',
      sha256: 'b'.repeat(64),
      parentArtifactId: '11111111-1111-4111-8111-111111111111',
      previewPages: 1,
      report: {
        mandatory: 'FAIL',
        unresolved: ['R_EVIDENCE', 'citation:missing-ref'],
        limitations: ['Visual confidence: UNKNOWN (no vision check ran).'],
        visual: { status: 'UNKNOWN', reason: 'No vision model configured.' },
        criteria: [
          { id: 'R_PASS_FIRST', mandatory: true, status: 'PASS', reason: 'Section structure matches.', located: 1 },
          { id: 'R_UNKNOWN_ADV', mandatory: false, status: 'UNKNOWN', reason: 'Advisory check inconclusive.', located: 0 },
          { id: 'R_FAIL_ADV', mandatory: false, status: 'FAIL', reason: 'Style note not satisfied.', located: 0 },
          { id: 'R_UNKNOWN_MAND', mandatory: true, status: 'UNKNOWN', reason: 'Reference could not be fetched.', located: 0 },
          { id: 'R_FAIL_MAND', mandatory: true, status: 'FAIL', reason: 'Missing required counter-argument.', located: 0 },
        ],
        checks: { pass: 3, fail: 2, unknown: 1 },
        brief: 'Draft incomplete.',
      },
    },
  });
}

function renderFolio(Folio: ComponentType<FolioProps>, folio: FolioView, extra: Partial<FolioProps> = {}): string {
  return renderToStaticMarkup(
    createElement(Folio, {
      folio,
      previewSrc: ['data:image/png;base64,AAA=', 'data:image/png;base64,BBB='].slice(0, folio.artifact?.previewPages ?? 0),
      onOpenFile: noop,
      onRevision: noop,
      onPause: noop,
      onResume: noop,
      onAbort: noop,
      ...extra,
    }),
  );
}

test('folio-imports-dedicated-stylesheet-with-theme-focus-and-responsive-rules', () => {
  const tsx = readFileSync(folioTsxPath, 'utf8');
  assert.match(tsx, /import\s+['"]\.\/Folio\.css['"]\s*;/);
  assert.equal(existsSync(folioCssPath), true, 'apps/desktop/src/Folio.css must exist');
  const css = readFileSync(folioCssPath, 'utf8');
  assert.match(css, /prefers-color-scheme:\s*dark/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media/);
});

test('folio-prioritizes-preview-and-collapses-technical-details-by-default', async () => {
  const Folio = await loadFolioComponent();
  const folio = preparedFolio();
  const html = renderFolio(Folio, folio);

  const previewIndex = html.indexOf('aria-label="Preview"');
  const checksIndex = html.indexOf('aria-label="Checks"');
  const technicalIndex = html.indexOf('data-testid="technical-details"');
  assert.ok(previewIndex > -1, 'Preview section must exist');
  assert.ok(checksIndex > previewIndex, 'Preview must precede Checks in DOM order');
  assert.ok(technicalIndex > previewIndex, 'Technical details must appear after Preview');

  // Technical details are inside a collapsed <details> (no open attribute) while keeping test ids intact.
  const technicalTagMatch = html.match(/<details[^>]*data-testid="technical-details"[^>]*>/);
  assert.ok(technicalTagMatch, 'Technical details must use a <details> element');
  assert.doesNotMatch(technicalTagMatch[0], /\bopen(?:=|\s|>)/, 'Technical details must be collapsed by default');
  assert.ok(html.includes(`data-testid="artifact-id">${folio.artifact!.artifactId}</code>`));
  assert.ok(html.includes(`data-testid="artifact-hash">${folio.artifact!.sha256}</code>`));

  // Preview images keep required test id and alt text.
  assert.equal((html.match(/data-testid="preview-page"/g) ?? []).length, 2);
  assert.ok(html.includes('alt="Page 1 of the rendered document"'));
  assert.ok(html.includes('alt="Page 2 of the rendered document"'));
});

test('folio-checks-show-summary-clean-collapsed-and-problems-first-expanded', async () => {
  const Folio = await loadFolioComponent();

  // Clean prepared artifact: summary visible, criteria details collapsed on request, limitations shown.
  const cleanHtml = renderFolio(Folio, preparedFolio());
  assert.ok(cleanHtml.includes('data-testid="checks-summary"'));
  assert.ok(cleanHtml.includes('0 failed'));
  assert.ok(cleanHtml.includes('data-testid="limitations"'));
  assert.ok(cleanHtml.includes('Visual confidence: UNKNOWN'));
  const cleanDetailsTag = cleanHtml.match(/<details[^>]*data-testid="criteria-details"[^>]*>/);
  assert.ok(cleanDetailsTag, 'Criteria list should be wrapped in a <details> disclosure');
  assert.doesNotMatch(cleanDetailsTag[0], /\bopen(?:=|\s|>)/, 'Passing criteria details should be collapsed by default');
  assert.equal((cleanHtml.match(/data-status="PASS"/g) ?? []).length, 2);
  assert.doesNotMatch(cleanHtml, /needs you/i);

  // Incomplete draft with problems: details open, unresolved shown, criteria sorted problems first.
  const badHtml = renderFolio(Folio, problemFolio());
  const badDetailsTag = badHtml.match(/<details[^>]*data-testid="criteria-details"[^>]*>/);
  assert.ok(badDetailsTag, 'Criteria disclosure must exist when problems are present');
  assert.match(badDetailsTag[0], /\bopen(?:=|\s|>)/, 'Criteria details should expand automatically when problems exist');

  const unresolvedIndex = badHtml.indexOf('data-testid="unresolved"');
  const criteriaIndex = badHtml.indexOf('data-testid="criteria"');
  assert.ok(unresolvedIndex > -1 && unresolvedIndex < criteriaIndex, 'Unresolved items must appear before the criteria list');

  const idsInOrder = Array.from(badHtml.matchAll(/<li[^>]*data-status="(?:PASS|FAIL|UNKNOWN)"[^>]*>[\s\S]*?<strong>([^<]+)<\/strong>/g)).map(
    (match) => match[1],
  );
  assert.deepEqual(idsInOrder, ['R_FAIL_MAND', 'R_FAIL_ADV', 'R_UNKNOWN_MAND', 'R_UNKNOWN_ADV', 'R_PASS_FIRST']);
  assert.ok(badHtml.includes('data-readiness="DRAFT_INCOMPLETE"'));
  assert.ok(badHtml.includes('Draft, not ready. Unresolved items are listed below.'));
});

test('folio-preserves-test-ids-actions-labels-and-no-invented-data', async () => {
  const Folio = await loadFolioComponent();

  // Prepared state with notice and revision note.
  const withNotice = renderFolio(
    Folio,
    preparedFolio({
      revision: { notes: 'Shorten the introduction.', source_work_id: 'work-0', parent_artifact_id: null },
    }),
    { notice: 'A revision order was created next to the original.' },
  );
  assert.ok(withNotice.includes('data-testid="folio"'));
  assert.ok(withNotice.includes('data-testid="folio-state"'));
  assert.ok(withNotice.includes('data-testid="notice"'));
  assert.ok(withNotice.includes('data-testid="revision-note"'));
  assert.ok(withNotice.includes('data-readiness="PREPARED_PRIVATE"'));
  assert.ok(withNotice.includes('Review is optional'));
  assert.ok(withNotice.includes('nothing has been submitted'));
  assert.ok(withNotice.includes('Open the editable file'));
  assert.ok(withNotice.includes('Request a revision (optional)'));
  assert.ok(withNotice.includes('for="notes"'));
  assert.ok(withNotice.includes('id="notes"'));
  assert.ok(withNotice.includes('Create revision order'));
  assert.doesNotMatch(withNotice, />[^<]*(?:approve|submit|send)[^<]*<\/button>/i);

  // No-artifact state: honest empty message, no fake hashes or revision form, correct disabled controls for PAUSED.
  const noArtifact = renderFolio(Folio, {
    work: {
      workId: 'work-empty',
      state: 'PAUSED',
      reason: null,
      nextAction: 'PREPARE_DRAFT',
      requirementRevisionId: 'revise-synthetic-report-v1',
      recordVersion: 1,
    },
    revision: null,
    artifact: null,
  });
  assert.ok(noArtifact.includes('data-testid="no-artifact"'));
  assert.ok(noArtifact.includes('Next: prepare draft.'));
  assert.equal(noArtifact.includes('data-testid="artifact-id"'), false);
  assert.equal(noArtifact.includes('data-testid="artifact-hash"'), false);
  assert.equal(noArtifact.includes('data-testid="notice"'), false);
  assert.equal(noArtifact.includes('data-testid="revision-note"'), false);
  assert.match(noArtifact, /<button[^>]*disabled=""[^>]*>Pause<\/button>/);
  assert.match(noArtifact, /<button(?![^>]*disabled)[^>]*>Resume<\/button>/);
});

test('folio-handles-unavailable-or-loading-previews-and-cancelled-controls', async () => {
  const Folio = await loadFolioComponent();

  const unavailable = renderFolio(
    Folio,
    preparedFolio({
      work: {
        workId: 'work-cancelled',
        state: 'CANCELLED',
        reason: null,
        nextAction: null,
        requirementRevisionId: 'synthetic-report-v3',
        recordVersion: 5,
      },
      artifact: {
        ...preparedFolio().artifact!,
        previewPages: 0,
        report: null,
      },
    }),
    { previewSrc: [] },
  );
  assert.ok(unavailable.includes('data-testid="preview-unavailable"'));
  assert.equal(unavailable.includes('data-testid="preview-page"'), false);
  assert.equal(unavailable.includes('aria-label="Checks"'), false);
  assert.match(unavailable, /<button[^>]*disabled=""[^>]*>Pause<\/button>/);
  assert.match(unavailable, /<button[^>]*disabled=""[^>]*>Resume<\/button>/);
  assert.match(unavailable, /<button[^>]*disabled=""[^>]*>Abort<\/button>/);

  const loading = renderFolio(Folio, preparedFolio(), { previewSrc: [undefined, undefined] });
  assert.ok(loading.includes('Loading page 1…'));
  assert.ok(loading.includes('Loading page 2…'));
});
