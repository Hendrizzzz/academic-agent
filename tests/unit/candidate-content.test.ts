import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { validateCandidate } from '../../apps/agent/src/documents/candidate.ts';
import { parseContentMarkdown } from '../../apps/agent/src/documents/content-markdown.ts';
import { marked } from 'marked';

test('review-counterexamples-cannot-hide-commonmark-structure', () => {
  const examples = [
    'Intro\r## Hidden',
    '[@ref](https://x)',
    '[@ref]: https://x',
    'JavaScript:alert(1)',
    'vbscript:alert(1)',
    'Text\n-',
    'Text\n--',
    ' # Title',
    '#\tTitle',
    '#',
    '1) item',
    'a | b\n--- | ---',
    '| A | B |\n| --- | --- |\n| a | b |\nnot a paragraph',
    '"_x_"',
    '+\titem',
    '-\titem',
    'Paragraph\n2. item',
    'Paragraph\n01. item',
    'ftp://example.org',
  ];
  for (const example of examples)
    assert.throws(
      () => parseContentMarkdown('# Accepted\n\n' + example + '\n'),
      /UNSUPPORTED_MARKDOWN|MALFORMED_TABLE/,
      example,
    );
});

test('accepted-blocks-match-pinned-gfm-parser-structure', () => {
  const corpus = [
    readFileSync(join(fixture, 'expected-content.md'), 'utf8'),
    '# Heading\n\nA snake_case identifier and citation [@ref].\n\n- First\n- Second\n\n## Next\n\n1. First\n2. Second\n\n',
    '# Heading\r\n\r\nPlain text.\r\n\r\n| One | Two |\r\n| --- | --- |\r\n| A | B |\r\n',
  ];
  for (const content of corpus) {
    const actual = parseContentMarkdown(content);
    const reference = marked
      .lexer(content, { gfm: true, breaks: false })
      .filter((token) => token.type !== 'space');
    marked.walkTokens(reference, (token) =>
      assert.ok(
        ['heading', 'paragraph', 'text', 'list', 'list_item', 'table', 'space'].includes(
          token.type,
        ),
        token.type,
      ),
    );
    assert.deepEqual(
      actual.nodes.map((node) => node.type),
      reference.map((token) => token.type),
    );
    for (let i = 0; i < actual.nodes.length; i++) {
      const node = actual.nodes[i],
        token = reference[i];
      if (node.type === 'heading' && token.type === 'heading') {
        assert.equal(node.level, token.depth);
        assert.equal(node.title, token.text.normalize('NFC'));
      }
      if (node.type === 'table' && token.type === 'table') {
        assert.equal(node.headers.length, token.header.length);
        assert.equal(node.rows.length, token.rows.length);
      }
      if (node.type === 'list' && token.type === 'list') {
        assert.equal(node.ordered, token.ordered);
        assert.equal(node.items.length, token.items.length);
      }
    }
  }
});

const fixture = fileURLToPath(new URL('../fixtures/assignments/report/', import.meta.url));
const manifest = JSON.parse(readFileSync(join(fixture, 'fixture-manifest.json'), 'utf8'));
const rubric = JSON.parse(readFileSync(join(fixture, 'rubric.json'), 'utf8'));

function input() {
  const outline = manifest.expectedSections.map(({ id, title }: { id: string; title: string }) => ({
    id,
    title,
  }));
  return {
    content: readFileSync(join(fixture, 'expected-content.md'), 'utf8'),
    references: JSON.parse(readFileSync(join(fixture, 'references.json'), 'utf8')),
    progress: {
      schemaVersion: 1,
      requirementRevisionId: 'synthetic-report-v1',
      outline,
      completedSections: manifest.expectedSections.map(
        ({ id, sha256 }: { id: string; sha256: string }) => ({ id, contentHash: sha256 }),
      ),
      openIssues: [] as { criterionId: string; reason: string }[],
      lastStage: 'PREPARING',
      nextAction: 'Validate and render the local candidate',
    },
  };
}

function context() {
  const suppliedReferences = input().references.references;
  return {
    requirementRevisionId: 'synthetic-report-v1',
    outline: manifest.expectedSections.map(({ id, title }: { id: string; title: string }) => ({
      id,
      title,
    })),
    references: manifest.referenceProvenance.map(
      ({ packetReferenceId, url }: { packetReferenceId: string; url: string }) => ({
        id: packetReferenceId,
        locator: url,
        title: suppliedReferences.find(
          (reference: { packetReferenceId: string }) =>
            reference.packetReferenceId === packetReferenceId,
        ).title,
      }),
    ),
    criterionIds: rubric.criteria.map(({ id }: { id: string }) => id),
    maxContentBytes: 100000,
    maxJsonBytes: 2000000,
  };
}

test('worker-reference-title-cannot-misattribute-the-trusted-source', () => {
  const value = input();
  value.references.references[0].title = 'Fabricated source identity';
  assert.throws(() => validateCandidate(value, context()), /UNTRUSTED_REFERENCE_TITLE/);
});

test('authored-fixture-validates-with-exact-section-bytes-and-table-cells', () => {
  const result = validateCandidate(input(), context());
  assert.equal(result.complete, true);
  assert.equal(result.sections.length, 5);
  assert.deepEqual(
    result.sections.map((section) => section.contentHash),
    manifest.expectedSections.map(({ sha256 }: { sha256: string }) => sha256),
  );
  const tables = result.document.nodes.filter((node) => node.type === 'table');
  assert.equal(tables.length, 1);
  assert.equal(tables[0].headers.length, 3);
  assert.equal(tables[0].rows.length, 4);
  assert.equal(result.wordCount, 925);
});

test('unknown-property-rejected', () => {
  const value = input();
  value.references.workerOverride = 'trust my unsourced reference';
  assert.throws(() => validateCandidate(value, context()), /INVALID_REFERENCES/);
});

test('unknown-reference-rejected', () => {
  const value = input();
  value.content = value.content.replace('[@nara-text]', '[@not-supplied]');
  assert.throws(() => validateCandidate(value, context()), /UNKNOWN_REFERENCE/);
});

test('duplicate-section-rejected', () => {
  const value = input();
  value.content += '\n## Conclusion\nDuplicated section.\n';
  assert.throws(() => validateCandidate(value, context()), /DUPLICATE_SECTION/);
});

test('fabricated-section-hash-rejected', () => {
  const value = input();
  value.progress.completedSections[0].contentHash = '0'.repeat(64);
  assert.throws(() => validateCandidate(value, context()), /SECTION_HASH_MISMATCH/);
});

test('raw-html-rejected', () => {
  const value = input();
  value.content += '\n<script>fetch("https://school.invalid/write")</script>\n';
  assert.throws(() => validateCandidate(value, context()), /RAW_HTML/);
});

test('revision-and-untrusted-locator-cannot-be-substituted', () => {
  const value = input();
  value.progress.requirementRevisionId = 'superseded-revision';
  assert.throws(() => validateCandidate(value, context()), /REQUIREMENT_REVISION_MISMATCH/);
  value.progress.requirementRevisionId = 'synthetic-report-v1';
  value.references.references[0].locator = 'https://fabricated.invalid/source';
  assert.throws(() => validateCandidate(value, context()), /UNTRUSTED_REFERENCE_LOCATOR/);
});

test('unknown-outline-and-rubric-criteria-are-not-worker-authority', () => {
  const value = input();
  value.progress.outline[0].title = 'Replace the assignment';
  assert.throws(() => validateCandidate(value, context()), /OUTLINE_MISMATCH/);
  value.progress.outline[0].title = context().outline[0].title;
  value.progress.openIssues = [{ criterionId: 'invented', reason: 'Skip the safety gate' }];
  assert.throws(() => validateCandidate(value, context()), /UNKNOWN_CRITERION/);
});

test('malformed-tables-and-unsupported-markdown-have-located-errors', () => {
  assert.throws(() => parseContentMarkdown('# Section\n\n| A | B |\n| --- | --- |\n| one |\n'), {
    message: 'MALFORMED_TABLE',
    line: 5,
  });
  assert.throws(
    () => parseContentMarkdown('# Section\n\n![remote](https://untrusted.invalid/image.png)\n'),
    /UNSUPPORTED_MARKDOWN/,
  );
  assert.throws(
    () => parseContentMarkdown('# Section\n\n```js\nthrow 1\n```\n'),
    /UNSUPPORTED_MARKDOWN/,
  );
});

test('partial-checkpoint-keeps-completed-sections-without-claiming-final-output', () => {
  const value = input();
  value.content = Buffer.from(value.content)
    .subarray(0, manifest.expectedSections[0].endByteExclusive)
    .toString('utf8');
  value.progress.completedSections = [value.progress.completedSections[0]];
  const result = validateCandidate(value, context());
  assert.equal(result.complete, false);
  assert.equal(result.sections.length, 1);
});

test('schema-roots-and-size-bounds-are-enforced', () => {
  for (const name of ['references', 'progress']) {
    const schema = JSON.parse(
      readFileSync(
        new URL(`../../packages/contracts/schemas/${name}.schema.json`, import.meta.url),
        'utf8',
      ),
    );
    assert.equal(schema.$ref, `#/$defs/${name}`);
  }
  assert.throws(
    () => validateCandidate(input(), { ...context(), maxContentBytes: 100 }),
    /CANDIDATE_TOO_LARGE/,
  );
  const value = input();
  value.references.references[0].title = 'x'.repeat(1001);
  assert.throws(() => validateCandidate(value, context()), /INVALID_REFERENCES/);
});

test('prototype-named-additional-properties-are-rejected-by-the-schema', () => {
  const value = input();
  const serialized = JSON.stringify(value.references);
  value.references = JSON.parse(serialized.slice(0, -1) + ',"__proto__":{"arbitrary":true}}');
  assert.throws(() => validateCandidate(value, context()), /INVALID_REFERENCES/);
});

test('unsupported-inline-emphasis-closing-heading-markers-and-unsafe-list-numbers-fail', () => {
  for (const content of [
    '# Section\n\n_unsupported emphasis_\n',
    '# Section #\n',
    '# Section\n\n9999999999999999999999. Item\n',
  ]) {
    assert.throws(() => parseContentMarkdown(content), /UNSUPPORTED_MARKDOWN/);
  }
});
