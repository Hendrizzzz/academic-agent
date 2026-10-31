import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContentMarkdown } from '../../apps/agent/src/documents/content-markdown.ts';
import {
  freezeCriteria,
  trackProgress,
  verifyArtifact,
} from '../../apps/agent/src/artifacts/verify.ts';
import type { CriterionReview, VerifyRequest } from '../../apps/agent/src/artifacts/verify.ts';

const root = new URL('../fixtures/assignments/report/', import.meta.url);
const content = readFileSync(new URL('expected-content.md', root), 'utf8');
const rubric = JSON.parse(readFileSync(new URL('rubric.json', root), 'utf8')) as {
  criteria: { id: string; mandatory: boolean; description: string; expectedSectionIds: string[] }[];
};
const referenceFile = JSON.parse(readFileSync(new URL('references.json', root), 'utf8')) as {
  references: { id: string; title: string }[];
};

const sectionIds = rubric.criteria[0].expectedSectionIds;
const parsed = parseContentMarkdown(content);
const outline = parsed.sections.map((section, index) => ({ id: sectionIds[index], title: section.title }));
const deterministic: Record<string, 'WORD_BAND' | 'STRUCTURE' | 'TABLE' | 'REFERENCES'> = {
  R_WORD_BAND: 'WORD_BAND',
  R_STRUCTURE: 'STRUCTURE',
  R_TABLE: 'TABLE',
  R_REFERENCES: 'REFERENCES',
};
const frozen = freezeCriteria(
  'synthetic-report-v1',
  rubric.criteria.map((criterion) => ({ ...criterion, check: deterministic[criterion.id] ?? 'REVIEW' })),
);
const render = {
  pages: 2,
  checks: [],
  mandatory: 'PASS' as const,
  textBounds: [],
  visual: { status: 'UNKNOWN' as const, reason: 'no vision' },
};

// A reviewer finding whose quote is the opening words of the first expected section.
function supportedReviews(text = content): CriterionReview[] {
  const document = parseContentMarkdown(text);
  return rubric.criteria
    .filter((criterion) => !deterministic[criterion.id])
    .map((criterion) => {
      const sectionId = criterion.expectedSectionIds[0];
      const title = outline.find((entry) => entry.id === sectionId)!.title;
      const section = document.sections.find((entry) => entry.title === title)!;
      const paragraph = section.nodes.find((node) => node.type === 'paragraph') as { children: { type: string; value?: string }[] };
      const quote = (paragraph.children[0].value as string).slice(0, 60);
      return {
        criterionId: criterion.id,
        verdict: 'SUPPORTED' as const,
        evidence: [{ sectionId, quote }],
        reviewer: { kind: 'SELF_REVIEW' as const, identity: 'fixture-reviewer' },
      };
    });
}

function request(overrides: Partial<VerifyRequest> = {}): VerifyRequest {
  return {
    candidateHash: 'a'.repeat(64),
    requirementRevisionId: 'synthetic-report-v1',
    policy: 'READINESS_V1',
    content,
    outline,
    criteria: frozen,
    references: referenceFile.references.map(({ id, title }) => ({ id, title, access: 'VERIFIED' as const })),
    wordBand: { min: 900, max: 1100 },
    requiredTables: [{ sectionId: 'comparison', minBodyRows: 3 }],
    render,
    reviews: supportedReviews(),
    ...overrides,
  };
}

test('corrected-mandatory-items-prepared', () => {
  const report = verifyArtifact(request());
  assert.deepEqual(report.unresolved, []);
  assert.equal(report.mandatory, 'PASS');
  assert.equal(report.readiness, 'PREPARED_PRIVATE');
  // Every criterion is located: deterministic ones by measured facts, reviewed ones by a found quote.
  assert.equal(report.criteria.length, rubric.criteria.length);
  for (const criterion of report.criteria) {
    assert.equal(criterion.status, 'PASS', criterion.id);
    assert.ok(criterion.evidence.length > 0, criterion.id);
  }
  const reviewed = report.criteria.find((criterion) => criterion.id === 'R_EVIDENCE')!;
  assert.equal(reviewed.evidence[0].kind, 'REVIEW');
  assert.equal(typeof (reviewed.evidence[0] as { offset?: number }).offset, 'number');
  assert.equal(report.candidateHash, 'a'.repeat(64));
});

test('missing-argument-incomplete', () => {
  // The preservation-PDF argument is absent: the section, the criterion and the word band all break.
  const without = content.replace(/## The case for PDF[\s\S]*?(?=## Evidence and comparison)/, '');
  assert.notEqual(without, content);
  const report = verifyArtifact(
    request({
      content: without,
      reviews: supportedReviews(content).map((review) =>
        review.criterionId === 'R_TWO_POSITIONS'
          ? { ...review, verdict: 'NOT_ADDRESSED' as const, evidence: [] }
          : review,
      ),
    }),
  );
  assert.equal(report.readiness, 'DRAFT_INCOMPLETE');
  assert.equal(report.mandatory, 'FAIL');
  const failed = new Set(report.unresolved);
  assert.ok(failed.has('R_TWO_POSITIONS'));
  assert.ok(failed.has('R_STRUCTURE'));
  assert.equal(report.criteria.find((criterion) => criterion.id === 'R_STRUCTURE')?.status, 'FAIL');
});

test('fake-citation-incomplete', () => {
  // A citation that no supplied reference supports, and one whose source was never accessible.
  const fake = content.replace('[@loc-pdfa]', '[@invented-source]');
  const report = verifyArtifact(request({ content: fake }));
  assert.equal(report.readiness, 'DRAFT_INCOMPLETE');
  const citation = report.citations.find((check) => check.id === 'citation:invented-source');
  assert.equal(citation?.status, 'FAIL');
  assert.equal(report.criteria.find((criterion) => criterion.id === 'R_REFERENCES')?.status, 'FAIL');
  // Inaccessible is distinguished from verified and from fake: UNKNOWN, still blocking.
  const inaccessible = verifyArtifact(
    request({
      references: request().references.map((reference) =>
        reference.id === 'loc-pdfa' ? { ...reference, access: 'INACCESSIBLE' as const } : reference,
      ),
    }),
  );
  assert.equal(inaccessible.citations.find((check) => check.id === 'citation:loc-pdfa')?.status, 'UNKNOWN');
  assert.equal(inaccessible.readiness, 'DRAFT_INCOMPLETE');
  assert.equal(inaccessible.mandatory, 'UNKNOWN');
  // A reviewer cannot launder fabricated evidence: a quote that is not in the section fails.
  const forged = verifyArtifact(
    request({
      reviews: supportedReviews().map((review) =>
        review.criterionId === 'R_EVIDENCE'
          ? { ...review, evidence: [{ sectionId: review.evidence[0].sectionId, quote: 'a sentence the document never says' }] }
          : review,
      ),
    }),
  );
  assert.equal(forged.criteria.find((criterion) => criterion.id === 'R_EVIDENCE')?.status, 'FAIL');
  assert.equal(forged.readiness, 'DRAFT_INCOMPLETE');
});

test('no-vision-unknown-disclosed', () => {
  const report = verifyArtifact(request());
  assert.equal(report.readiness, 'PREPARED_PRIVATE');
  assert.equal(report.visual.status, 'UNKNOWN');
  assert.ok(report.limitations.some((line) => /visual/i.test(line) && /UNKNOWN/.test(line)));
  assert.ok(report.limitations.some((line) => /self-review/i.test(line)));
  // Unavailable vision alone never blocks, but is never turned into a pass.
  assert.equal(JSON.stringify(report).includes('"visual":{"status":"PASS"'), false);
  // A detected unreadable/split required table is a mandatory failure, not a visual opinion.
  const broken = verifyArtifact(
    request({
      render: {
        ...render,
        mandatory: 'FAIL',
        checks: [{ id: 'row-not-split:0.2', status: 'FAIL', detail: 'row stays on one page', location: 'table 1 row 3' }],
      },
    }),
  );
  assert.equal(broken.readiness, 'DRAFT_INCOMPLETE');
  assert.ok(broken.unresolved.includes('render:row-not-split:0.2'));
  // Missing renderer evidence is UNKNOWN and blocks readiness.
  const missing = verifyArtifact(request({ render: undefined }));
  assert.equal(missing.readiness, 'DRAFT_INCOMPLETE');
  assert.equal(missing.mandatory, 'UNKNOWN');
});

test('frozen-mandatory-status-cannot-be-downgraded', () => {
  const weakened = {
    ...frozen,
    criteria: frozen.criteria.map((criterion) => (criterion.id === 'R_TABLE' ? { ...criterion, mandatory: false } : criterion)),
  };
  assert.throws(() => verifyArtifact(request({ criteria: weakened })), /CRITERIA_NOT_FROZEN/);
  assert.throws(() => verifyArtifact(request({ criteria: { criteria: [], digest: 'f'.repeat(64) } as never })), /CRITERIA_NOT_FROZEN/);
  assert.throws(() => verifyArtifact(request({ requirementRevisionId: 'another-revision' })), /REQUIREMENT_REVISION_MISMATCH/);
  assert.throws(() => verifyArtifact(request({ policy: 'READINESS_V2' as never })), /UNSUPPORTED_POLICY/);
});

test('nonprogress-checkpoint-after-two-revisions-without-progress', () => {
  let history = trackProgress(undefined, ['R_A', 'R_B'], 0);
  assert.equal(history.nonprogress, false);
  history = trackProgress(history, ['R_A', 'R_B'], 0);
  assert.equal(history.consecutive, 1);
  assert.equal(history.nonprogress, false);
  history = trackProgress(history, ['R_A', 'R_B'], 0);
  assert.equal(history.consecutive, 2);
  assert.equal(history.nonprogress, true);
  // Removing an unresolved item, or verified new evidence, resets the counter.
  assert.equal(trackProgress(history, ['R_A'], 0).consecutive, 0);
  assert.equal(trackProgress(history, ['R_A', 'R_B'], 1).consecutive, 0);
  // A new requirement revision starts a new scope.
  assert.equal(trackProgress(history, ['R_A', 'R_B'], 0, 'next-revision').consecutive, 0);
});
