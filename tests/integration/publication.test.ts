import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';
import { generateDocx } from '../../apps/agent/src/artifacts/docx.ts';
import { discoverRenderer, renderDocxToPdf } from '../../apps/agent/src/artifacts/render.ts';
import { validateRender } from '../../apps/agent/src/artifacts/validate.ts';
import { verifyArtifact } from '../../apps/agent/src/artifacts/verify.ts';
import { preparationBrief, publishCandidate } from '../../apps/agent/src/artifacts/publish.ts';
import { content, referenceFile, request as verifyRequest, render as syntheticRender } from '../fixtures/artifacts/verification.ts';

const profile = 'publication-profile';
const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

async function setup() {
  const root = mkdtempSync(join(tmpdir(), 'academic-publication-'));
  let store = new Store(root, profile);
  store.createProject('project');
  store.createRevision('project', 'synthetic-report-v1');
  const work = store.enqueueWork('project', 'synthetic-report-v1');
  const fence = store.beginAttempt(work.id);
  const generated = await generateDocx({ markdown: content, title: 'Format comparison', references: referenceFile.references });
  const stagingPath = join(root, 'candidate.docx');
  writeFileSync(stagingPath, generated.docx);
  const candidateHash = sha(generated.docx);
  return {
    root,
    work,
    fence,
    generated,
    stagingPath,
    candidateHash,
    get store() {
      return store;
    },
    reopen() {
      store.close();
      store = new Store(root, profile);
      return store;
    },
    report(overrides = {}) {
      return verifyArtifact(verifyRequest({ candidateHash, ...overrides }));
    },
    publish(overrides: Record<string, unknown> = {}) {
      return publishCandidate(store, {
        fence,
        stagingPath,
        sha256: candidateHash,
        expectedRequirementRevisionId: 'synthetic-report-v1',
        report: verifyArtifact(verifyRequest({ candidateHash })),
        ...overrides,
      } as never);
    },
    cleanup() {
      store.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}

test('verifying-handoff-is-fenced-and-publish-requires-it', async () => {
  const s = await setup();
  try {
    // Publishing straight from PREPARING is a typed conflict: nothing is claimed ready.
    assert.deepEqual(s.publish(), { status: 'CONFLICT', code: 'NOT_VERIFYING' });
    assert.equal(s.store.getWork(s.work.id)?.state, 'PREPARING');
    s.store.beginVerification(s.fence);
    assert.equal(s.store.getWork(s.work.id)?.state, 'VERIFYING');
    assert.throws(() => s.store.beginVerification(s.fence), /INVALID_TRANSITION/);
    s.store.takeOver(s.work.id);
    assert.throws(() => s.store.beginVerification(s.fence), /STALE_ATTEMPT/);
  } finally {
    s.cleanup();
  }
});

test('prepared-private-publication-is-atomic-immutable-and-survives-restart', async () => {
  const s = await setup();
  try {
    s.store.beginVerification(s.fence);
    const result = s.publish();
    assert.equal(result.status, 'PUBLISHED');
    if (result.status !== 'PUBLISHED') return;
    assert.equal(result.readiness, 'PREPARED_PRIVATE');
    assert.equal(result.sha256, s.candidateHash);
    assert.equal(result.requirementRevisionId, 'synthetic-report-v1');
    assert.equal(result.versionId, result.artifactId);
    assert.equal(sha(readFileSync(result.path)), s.candidateHash);
    const work = s.store.getWork(s.work.id)!;
    assert.equal(work.state, 'PREPARED_PRIVATE');
    assert.equal(work.current_attempt_id, null);
    assert.equal(s.store.db.prepare('SELECT phase FROM publication_journal WHERE id=?').get(result.artifactId)?.phase, 'COMMITTED');
    assert.equal(s.store.db.prepare('SELECT COUNT(*) AS n FROM attempts WHERE work_id=? AND active=1').get(s.work.id)?.n, 0);
    // Restart: reconcile keeps the verified artifact, and the same immutable version and report resolve.
    const reopened = s.reopen();
    assert.deepEqual(reopened.reconcile(), { quarantined: 0, orphans: 0, invalidArtifacts: 0 });
    const latest = reopened.latestArtifact(s.work.id)!;
    assert.equal(latest.id, result.artifactId);
    assert.equal(latest.sha256, s.candidateHash);
    assert.equal(latest.readiness, 'PREPARED_PRIVATE');
    const stored = reopened.verificationReport(result.artifactId)!;
    assert.equal(stored.sha256, result.reportSha256);
    assert.equal((stored.body as { candidateHash: string }).candidateHash, s.candidateHash);
    assert.match(stored.brief, /Readiness: PREPARED_PRIVATE/);
    assert.match(stored.brief, /Nothing has been submitted/);
    // The report is immutable even to direct SQL.
    assert.throws(() => reopened.db.prepare('UPDATE verification_reports SET readiness=? WHERE artifact_id=?').run('DRAFT_INCOMPLETE', result.artifactId), /IMMUTABLE_REPORT/);
    assert.throws(() => reopened.db.prepare('DELETE FROM verification_reports WHERE artifact_id=?').run(result.artifactId), /IMMUTABLE_REPORT/);
    // A second publication with the same fence cannot overwrite it.
    assert.deepEqual(s.publish(), { status: 'CONFLICT', code: 'STALE_ATTEMPT' });
    assert.equal(reopened.artifacts(s.work.id).length, 1);
  } finally {
    s.cleanup();
  }
});

test('draft-incomplete-is-published-visibly-and-never-ready', async () => {
  const s = await setup();
  try {
    s.store.beginVerification(s.fence);
    const without = content.replace(/## The case for PDF[\s\S]*?(?=## Evidence and comparison)/, '');
    const report = s.report({ content: without });
    assert.equal(report.readiness, 'DRAFT_INCOMPLETE');
    const result = s.publish({ report });
    assert.equal(result.status, 'PUBLISHED');
    if (result.status !== 'PUBLISHED') return;
    assert.equal(result.readiness, 'DRAFT_INCOMPLETE');
    assert.equal(s.store.getWork(s.work.id)?.state, 'DRAFT_INCOMPLETE');
    assert.equal(s.store.latestArtifact(s.work.id)?.readiness, 'DRAFT_INCOMPLETE');
    const stored = s.store.verificationReport(result.artifactId)!;
    assert.match(stored.brief, /not ready/);
    assert.match(stored.brief, /R_TWO_POSITIONS/);
    // The bytes remain retrievable and hash-verified.
    assert.equal(sha(readFileSync(result.path)), s.candidateHash);
  } finally {
    s.cleanup();
  }
});

test('conflicts-are-typed-and-retain-the-candidate-without-publishing', async () => {
  const s = await setup();
  try {
    s.store.beginVerification(s.fence);
    const before = () => ({
      artifacts: s.store.artifacts(s.work.id).length,
      candidate: sha(readFileSync(s.stagingPath)),
      state: s.store.getWork(s.work.id)?.state,
    });
    const initial = before();
    const conflicts: [string, Record<string, unknown>][] = [
      ['REQUIREMENT_REVISION_MISMATCH', { expectedRequirementRevisionId: 'a-newer-revision' }],
      ['HASH_MISMATCH', { sha256: sha('different bytes') }],
      ['REPORT_NOT_TRUSTED', { report: JSON.parse(JSON.stringify(s.report())) }],
      ['PRIOR_ARTIFACT_MISMATCH', { priorArtifactId: 'f0f0f0f0-0000-4000-8000-000000000000' }],
      ['HASH_MISMATCH', { report: s.report({ candidateHash: 'b'.repeat(64) }) }],
    ];
    for (const [code, overrides] of conflicts) assert.deepEqual(s.publish(overrides), { status: 'CONFLICT', code }, code);
    // A hand-built report that claims readiness it did not earn is refused even if it is issued data.
    const forged = { ...s.report({ render: undefined }), readiness: 'PREPARED_PRIVATE', mandatory: 'PASS', unresolved: [] };
    assert.deepEqual(s.publish({ report: forged }), { status: 'CONFLICT', code: 'REPORT_NOT_TRUSTED' });
    assert.deepEqual(before(), initial);
    // A student takeover while verification runs: ownership mismatch, candidate intact, no artifact.
    s.store.takeOver(s.work.id);
    assert.deepEqual(s.publish(), { status: 'CONFLICT', code: 'OWNERSHIP_MISMATCH' });
    assert.equal(s.store.artifacts(s.work.id).length, 0);
    assert.equal(sha(readFileSync(s.stagingPath)), s.candidateHash);
    assert.equal(s.store.getWork(s.work.id)?.state, 'PAUSED');
    // A refused staging path is an error, never a publication.
    assert.throws(() => s.publish({ stagingPath: s.root }), /STAGING_PATH_REFUSED/);
  } finally {
    s.cleanup();
  }
});

test('database-failure-after-rename-publishes-nothing-and-quarantines-the-bytes', async () => {
  const s = await setup();
  try {
    s.store.beginVerification(s.fence);
    s.store.db.exec("CREATE TRIGGER fail_report BEFORE INSERT ON verification_reports BEGIN SELECT RAISE(ABORT,'INJECTED_DB_FAILURE'); END;");
    assert.throws(() => s.publish(), /INJECTED_DB_FAILURE/);
    s.store.db.exec('DROP TRIGGER fail_report');
    // Nothing is ready: the work is still VERIFYING under the same attempt and no artifact row exists.
    assert.equal(s.store.getWork(s.work.id)?.state, 'VERIFYING');
    assert.equal(s.store.artifacts(s.work.id).length, 0);
    assert.equal(s.store.latestArtifact(s.work.id), undefined);
    const summary = s.store.reconcile();
    assert.ok(summary.quarantined + summary.orphans >= 1);
    assert.equal(readdirSync(join(s.root, 'artifacts')).length, 0);
    assert.ok(readdirSync(join(s.root, 'quarantine')).length >= 1);
    // The attempt is still valid, so a corrected publication succeeds afterwards.
    const retry = s.publish();
    assert.equal(retry.status, 'PUBLISHED');
  } finally {
    s.cleanup();
  }
});

test('revised-publication-chains-to-the-prior-version', async () => {
  const s = await setup();
  try {
    s.store.beginVerification(s.fence);
    const first = s.publish();
    assert.equal(first.status, 'PUBLISHED');
    if (first.status !== 'PUBLISHED') return;
    // A later draft state returns to READY_TO_PREPARE through the engine; model that transition directly.
    s.store.db.prepare("UPDATE work_orders SET state='READY_TO_PREPARE' WHERE id=?").run(s.work.id);
    const fence = s.store.beginAttempt(s.work.id);
    s.store.beginVerification(fence);
    const revised = await generateDocx({ markdown: content, title: 'Format comparison v2', references: referenceFile.references });
    const path = join(s.root, 'candidate-v2.docx');
    writeFileSync(path, revised.docx);
    const hash = sha(revised.docx);
    const report = verifyArtifact(verifyRequest({ candidateHash: hash }));
    // Without naming the prior version the CAS refuses; with it the new immutable version is chained.
    const base = { fence, stagingPath: path, sha256: hash, expectedRequirementRevisionId: 'synthetic-report-v1', report };
    assert.deepEqual(publishCandidate(s.store, base as never), { status: 'CONFLICT', code: 'PRIOR_ARTIFACT_MISMATCH' });
    const second = publishCandidate(s.store, { ...base, priorArtifactId: first.artifactId } as never);
    assert.equal(second.status, 'PUBLISHED');
    if (second.status !== 'PUBLISHED') return;
    assert.notEqual(second.artifactId, first.artifactId);
    assert.equal(s.store.latestArtifact(s.work.id)?.parent_artifact_id, first.artifactId);
    assert.equal(s.store.artifacts(s.work.id).length, 2);
    // The earlier immutable version and its report are untouched.
    assert.equal(sha(readFileSync(first.path)), s.candidateHash);
    assert.equal(s.store.verificationReport(first.artifactId)?.sha256, first.reportSha256);
  } finally {
    s.cleanup();
  }
});

let renderer: ReturnType<typeof discoverRenderer> | undefined;
try {
  renderer = discoverRenderer();
} catch {
  renderer = undefined;
}

test('real-render-evidence-drives-publication-readiness', renderer ? {} : { skip: 'RENDERER_UNAVAILABLE' }, async () => {
  const s = await setup();
  const work = mkdtempSync(join(tmpdir(), 'academic-publication-render-'));
  try {
    const rendered = await renderDocxToPdf({ docx: s.generated.docx, workDirectory: work });
    const validation = await validateRender({ manifest: s.generated.manifest, docx: s.generated.docx, pdf: rendered.pdf });
    assert.equal(validation.mandatory, 'PASS');
    s.store.beginVerification(s.fence);
    const report = verifyArtifact(verifyRequest({ candidateHash: s.candidateHash, render: validation }));
    assert.equal(report.readiness, 'PREPARED_PRIVATE');
    assert.equal(report.visual.status, 'UNKNOWN');
    const result = s.publish({ report });
    assert.equal(result.status === 'PUBLISHED' && result.readiness, 'PREPARED_PRIVATE');
    assert.match(preparationBrief(report), /Visual confidence: UNKNOWN/);
    void syntheticRender;
    void existsSync;
  } finally {
    rmSync(work, { recursive: true, force: true });
    s.cleanup();
  }
});

// ---- injected filesystem faults (labelled injected, not real disk exhaustion) ----
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mock } from 'node:test';

function failing(method: 'writeFileSync' | 'renameSync', code: string, when: (path: string) => boolean) {
  const original = fs[method] as (...args: any[]) => unknown;
  mock.method(fs, method as never, ((...args: any[]) => {
    if (when(String(args[0]))) throw Object.assign(new Error(`${code}: injected ${method}`), { code });
    return original(...args);
  }) as never);
  syncBuiltinESMExports();
  return () => {
    mock.restoreAll();
    syncBuiltinESMExports();
  };
}

test('disk-full-and-access-denied-during-publication-keep-the-prior-version', async () => {
  const s = await setup();
  try {
    s.store.beginVerification(s.fence);
    const first = s.publish();
    assert.equal(first.status, 'PUBLISHED');
    if (first.status !== 'PUBLISHED') return;
    s.store.db.prepare("UPDATE work_orders SET state='READY_TO_PREPARE' WHERE id=?").run(s.work.id);
    const fence = s.store.beginAttempt(s.work.id);
    s.store.beginVerification(fence);
    const revised = await generateDocx({ markdown: content, title: 'Format comparison v2', references: referenceFile.references });
    const path = join(s.root, 'candidate-v2.docx');
    writeFileSync(path, revised.docx);
    const hash = sha(revised.docx);
    const base = {
      fence,
      stagingPath: path,
      sha256: hash,
      expectedRequirementRevisionId: 'synthetic-report-v1',
      report: verifyArtifact(verifyRequest({ candidateHash: hash })),
      priorArtifactId: first.artifactId,
    };
    const intact = () => {
      assert.equal(sha(readFileSync(first.path)), s.candidateHash);
      assert.equal(s.store.latestArtifact(s.work.id)?.id, first.artifactId);
      assert.equal(s.store.artifacts(s.work.id).length, 1);
      assert.equal(s.store.verificationReport(first.artifactId)?.sha256, first.reportSha256);
      assert.equal(s.store.getWork(s.work.id)?.state, 'VERIFYING');
    };
    // Disk full while staging the new candidate bytes.
    let restore = failing('writeFileSync', 'ENOSPC', (target) => target.includes(join(s.root, 'candidates')));
    try {
      assert.throws(() => publishCandidate(s.store, base as never), /ENOSPC/);
    } finally {
      restore();
    }
    intact();
    // Access denied while moving the staged candidate into place (inside the publication transaction).
    restore = failing('renameSync', 'EACCES', (target) => target.includes(join(s.root, 'candidates')));
    try {
      assert.throws(() => publishCandidate(s.store, base as never), /EACCES/);
    } finally {
      restore();
    }
    intact();
    // Faults cleared: the same attempt publishes the new version, chained to the preserved one.
    const reconciled = s.store.reconcile();
    assert.ok(reconciled.quarantined + reconciled.orphans >= 1);
    const second = publishCandidate(s.store, base as never);
    assert.equal(second.status, 'PUBLISHED');
    assert.equal(s.store.artifacts(s.work.id).length, 2);
    assert.equal(sha(readFileSync(first.path)), s.candidateHash);
  } finally {
    s.cleanup();
  }
});
