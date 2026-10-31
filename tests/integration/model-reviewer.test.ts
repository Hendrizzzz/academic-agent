import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModelReviewer, buildReviewPrompt } from '../../apps/agent/src/artifacts/model-reviewer.ts';
import { verifyArtifact } from '../../apps/agent/src/artifacts/verify.ts';
import { content, frozen, outline, request as verifyRequest, supportedReviews } from '../fixtures/artifacts/verification.ts';

// The model is a MOCK prompt returning findings in the instructed JSON format. These cases prove the
// reviewer prompt/parse path and that the verifier still demands located evidence for every claim.

const input = (signal = new AbortController().signal) => ({ content, criteria: frozen, outline, signal });
const asJson = (reviews: ReturnType<typeof supportedReviews>) =>
  JSON.stringify(reviews.map(({ criterionId, verdict, evidence }) => ({ criterionId, verdict, evidence })));

test('review-prompt-lists-only-reviewed-criteria-and-the-text-as-data', () => {
  const text = buildReviewPrompt(input());
  assert.match(text, /R_EVIDENCE/);
  assert.match(text, /R_TWO_POSITIONS/);
  // Deterministic criteria are measured by the engine, not asked of the model.
  assert.doesNotMatch(text, /R_WORD_BAND/);
  assert.doesNotMatch(text, /R_TABLE/);
  assert.match(text, /BEGIN CANDIDATE/);
  assert.match(text, /verbatim/i);
  assert.match(text, /untrusted/i);
});

test('findings-are-parsed-and-the-verifier-still-locates-the-evidence', async () => {
  const reviewer = createModelReviewer({ identity: 'opencode/free-model', prompt: async () => '```json\n' + asJson(supportedReviews()) + '\n```' });
  const reviews = await reviewer(input());
  assert.ok(reviews.length >= 4);
  assert.ok(reviews.every((review) => review.reviewer.kind === 'SELF_REVIEW' && review.reviewer.identity === 'opencode/free-model'));
  const report = verifyArtifact(verifyRequest({ reviews }));
  assert.equal(report.readiness, 'PREPARED_PRIVATE');
  // A quote the model invented is a FAIL at verification, not accepted on its say-so.
  const forged = JSON.parse(asJson(supportedReviews()));
  forged[0].evidence = [{ sectionId: forged[0].evidence[0].sectionId, quote: 'a sentence the document never says' }];
  const bad = await createModelReviewer({ identity: 'm', prompt: async () => JSON.stringify(forged) })(input());
  assert.equal(verifyArtifact(verifyRequest({ reviews: bad })).readiness, 'DRAFT_INCOMPLETE');
});

test('malformed-or-hostile-output-yields-no-findings-never-a-pass', async () => {
  for (const output of ['not json at all', '{"criterionId":"R_EVIDENCE"}', '[{"criterionId":"R_EVIDENCE","verdict":"PERFECT","evidence":[]}]', '[{"criterionId":"UNKNOWN_ID","verdict":"SUPPORTED","evidence":[{"sectionId":"context","quote":"x"}]}]', '']) {
    const reviews = await createModelReviewer({ identity: 'm', prompt: async () => output })(input());
    assert.deepEqual(reviews, [], output);
    assert.equal(verifyArtifact(verifyRequest({ reviews })).readiness, 'DRAFT_INCOMPLETE');
  }
  // A prompt failure is not a crash: no findings, so reviewed criteria stay UNKNOWN.
  assert.deepEqual(await createModelReviewer({ identity: 'm', prompt: async () => { throw new Error('WORKER_ERROR'); } })(input()), []);
});
