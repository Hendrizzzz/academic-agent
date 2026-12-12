import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';
import { prepareArtifact } from '../../apps/agent/src/artifacts/pipeline.ts';
import type { PrepareRequest } from '../../apps/agent/src/artifacts/pipeline.ts';
import { publishCandidate } from '../../apps/agent/src/artifacts/publish.ts';
import { discoverRenderer } from '../../apps/agent/src/artifacts/render.ts';
import type { SectionWorker } from '../../apps/agent/src/workers/shared/runner.ts';
import { packetFixture, references } from '../fixtures/opencode/candidate-packet.ts';
import { frozen, supportedReviews } from '../fixtures/artifacts/verification.ts';

// Deterministic crash/restart proofs. The model is a MOCK section worker returning the committed
// synthetic fixture text, so none of this is live-inference evidence; the render is the real
// LibreOffice and the store, packet, runner, verifier and publisher are the production paths.

const profile = 'restart-profile';

test('late reviewer findings cannot turn unknown criteria into passes', async (t) => {
  const s = setup();
  t.after(s.cleanup);
  const outcome = await prepareArtifact(s.request({
    renderer: { path: join(s.renderDirectory, 'missing.exe'), version: '0.0.0' },
    reviewTimeoutMs: 10,
    reviewer: async ({ signal }) => {
      await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));
      return supportedReviews();
    },
  }));
  assert.equal(outcome.status, 'PUBLISHED');
  assert.ok(outcome.report.criteria.some(criterion => criterion.status === 'UNKNOWN'));
});
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

let renderer: ReturnType<typeof discoverRenderer> | undefined;
try {
  renderer = discoverRenderer();
} catch {
  renderer = undefined;
}
const needsRenderer = renderer ? {} : { skip: 'RENDERER_UNAVAILABLE: LibreOffice not detected' };

function setup(workAction = 'prepare') {
  const storeRoot = mkdtempSync(join(tmpdir(), 'academic-restart-store-'));
  const renderDirectory = mkdtempSync(join(tmpdir(), 'academic-restart-render-'));
  let store = new Store(storeRoot, profile);
  store.createProject('project');
  store.createRevision('project', 'synthetic-report-v1');
  const work = store.enqueueWork('project', 'synthetic-report-v1', workAction);
  const f = packetFixture(work.id);
  let binding: Pick<typeof f, "route" | "packet"> = f;
  const answers = new Map<string, string>(f.sections.map((section: any) => [section.id, section.markdown]));
  const calls: string[] = [];
  const worker: SectionWorker = {
    async generateSection(request) {
      calls.push(request.sectionId);
      return { markdown: answers.get(request.sectionId)!, references };
    },
  };
  const request = (overrides: Partial<PrepareRequest> = {}): PrepareRequest => ({
    store,
    profileRoot: f.root,
    workId: work.id,
    route: binding.route,
    recheckRoute: () => binding.route,
    packet: binding.packet,
    packetSource: 'SANITIZED_FIXTURE',
    plan: { requirementRevisionId: 'synthetic-report-v1', outline: f.outline },
    worker,
    title: 'Format comparison',
    criteria: frozen,
    wordBand: { min: 900, max: 1100 },
    requiredTables: [{ sectionId: 'comparison', minBodyRows: 3 }],
    reviewer: async () => supportedReviews(),
    renderDirectory,
    ...overrides,
  });
  return {
    f,
    work,
    calls,
    worker,
    request,
    storeRoot,
    renderDirectory,
    // Manual relaunch: the old process is gone; a new one opens the same profile.
    relaunch() {
      store.close();
      // A new process must acquire fresh authority. Keep the same snapshots and candidate.
      binding = f.renewFixture();
      store = new Store(storeRoot, profile);
      return store;
    },
    get store() {
      return store;
    },
    cleanup() {
      store.close();
      rmSync(storeRoot, { recursive: true, force: true });
      rmSync(renderDirectory, { recursive: true, force: true });
      f.dispose();
    },
  };
}

test('crash-before-db-commit-reconciles', needsRenderer, async () => {
  const s = setup();
  try {
    // The engine dies after the artifact file moved but before the database commit completes.
    s.store.db.exec("CREATE TRIGGER die_at_commit BEFORE INSERT ON verification_reports BEGIN SELECT RAISE(ABORT,'INJECTED_CRASH'); END;");
    const crashed = await prepareArtifact(s.request());
    // The engine survives the commit failure: it releases the attempt (no stuck VERIFYING) and reports the code.
    assert.deepEqual(crashed, { status: 'VERIFICATION_ERROR', code: 'INJECTED_CRASH' });
    assert.equal(s.store.getWork(s.work.id)?.state, 'RETRYING');
    assert.equal(s.store.artifacts(s.work.id).length, 0);
    const callsBefore = s.calls.length;
    // New process: fence the interrupted attempt, reconcile the journal, retain the bytes.
    const store = s.relaunch();
    // The injected crash trigger lived in the dead process's session, not in the recovered engine.
    store.db.exec('DROP TRIGGER IF EXISTS die_at_commit');
    store.fenceInterrupted();
    assert.equal(store.getWork(s.work.id)?.state, 'RETRYING');
    const summary = store.reconcile();
    assert.ok(summary.quarantined + summary.orphans >= 1);
    assert.equal(readdirSync(join(s.storeRoot, 'artifacts')).length, 0);
    assert.ok(readdirSync(join(s.storeRoot, 'quarantine')).length >= 1);
    // The trigger was part of the dead process; rerun resumes from the checkpointed sections.
    const outcome = await prepareArtifact(s.request({ store }));
    assert.equal(outcome.status, 'PUBLISHED');
    if (outcome.status !== 'PUBLISHED') return;
    assert.equal(s.calls.length, callsBefore, 'no section is regenerated');
    assert.equal(outcome.artifact.readiness, 'PREPARED_PRIVATE');
    assert.equal(store.artifacts(s.work.id).length, 1);
    assert.equal(store.getWork(s.work.id)?.attempt_seq, 2);
    assert.equal(sha(readFileSync(outcome.artifact.path)), outcome.artifact.sha256);
  } finally {
    s.cleanup();
  }
});

test('late-old-attempt-rejected', needsRenderer, async () => {
  const s = setup();
  try {
    // Attempt 1 produced a candidate and reached VERIFYING, then the process died.
    const first = await prepareArtifact(
      s.request({ reviewer: async () => { throw new Error('process died during review'); }, renderTimeoutMs: 120000 }),
    );
    // A reviewer failure is not a crash: it leaves mandatory criteria UNKNOWN and publishes a draft.
    assert.equal(first.status, 'PUBLISHED');
    if (first.status !== 'PUBLISHED') return;
    assert.equal(first.artifact.readiness, 'DRAFT_INCOMPLETE');
    assert.ok(first.report.unresolved.includes('R_EVIDENCE'));
    const oldFence = { workId: s.work.id, attemptId: 'old', attemptSeq: 1, requirementRevisionId: 'synthetic-report-v1', ownershipEpoch: 0 };
    const staged = readdirSync(s.renderDirectory).find((name) => name.endsWith('.docx'))!;
    // Late callbacks from the finished attempt: checkpoint, event and a duplicate publication are all refused.
    assert.throws(() => s.store.checkpoint(oldFence, { late: true }), /STALE_ATTEMPT/);
    assert.throws(() => s.store.event(oldFence, { late: true }), /STALE_ATTEMPT/);
    const duplicate = publishCandidate(s.store, {
      fence: oldFence,
      stagingPath: join(s.renderDirectory, staged),
      sha256: first.artifact.sha256,
      expectedRequirementRevisionId: 'synthetic-report-v1',
      report: first.report,
    });
    assert.equal(duplicate.status, 'CONFLICT');
    assert.equal(s.store.artifacts(s.work.id).length, 1);
    assert.equal(s.store.latestArtifact(s.work.id)?.id, first.artifact.artifactId);
  } finally {
    s.cleanup();
  }
});

test('no-free-model-waits', needsRenderer, async () => {
  const s = setup();
  try {
    let eligible = false;
    let tripped = false;
    const gated = () => (eligible ? s.f.route : ({ status: 'BLOCKED', reason: 'NO_ELIGIBLE_ROUTE' } as never));
    // Nothing eligible at all: no claim, no dispatch, no artifact, work stays runnable.
    assert.deepEqual(await prepareArtifact(s.request({ recheckRoute: gated })), { status: 'WAITING_MODEL', reason: 'ROUTE_NOT_CURRENT' });
    assert.deepEqual(s.calls, []);
    assert.equal(s.store.getWork(s.work.id)?.state, 'READY_TO_PREPARE');
    assert.equal(s.store.getWork(s.work.id)?.attempt_seq, 0);
    assert.equal(s.store.artifacts(s.work.id).length, 0);
    // A route that disappears mid-run parks the work with the completed sections intact.
    eligible = true;
    const dropping: SectionWorker = {
      async generateSection(request) {
        const produced = await s.worker.generateSection(request);
        if (s.calls.length === 2 && !tripped) {
          tripped = true;
          eligible = false;
        }
        return produced;
      },
    };
    s.calls.length = 0;
    const parked = await prepareArtifact(s.request({ recheckRoute: gated, worker: dropping }));
    assert.equal(parked.status, 'WAITING_MODEL');
    assert.equal(s.store.getWork(s.work.id)?.state, 'WAITING_MODEL');
    assert.equal(s.store.artifacts(s.work.id).length, 0);
    const generatedSoFar = s.calls.length;
    // Still nothing eligible: still no dispatch, no render, no publication.
    assert.equal((await prepareArtifact(s.request({ recheckRoute: gated, worker: dropping }))).status, 'WAITING_MODEL');
    assert.equal(s.calls.length, generatedSoFar);
    // Route re-enabled: the actual next safe step runs (remaining sections only) and publishes.
    eligible = true;
    const resumed = await prepareArtifact(s.request({ recheckRoute: gated, worker: dropping }));
    assert.equal(resumed.status, 'PUBLISHED');
    assert.equal(s.calls.length, 5, 'each section generated exactly once across the whole sequence');
    if (resumed.status === 'PUBLISHED') assert.equal(resumed.artifact.readiness, 'PREPARED_PRIVATE');
  } finally {
    s.cleanup();
  }
});

test('manual-os-relaunch-resumes', needsRenderer, async () => {
  const s = setup();
  try {
    // The machine/engine disappears while the third section is being produced.
    const dying: SectionWorker = {
      async generateSection(request) {
        if (request.sectionId === 'pdf-position') throw new Error('machine powered off');
        return s.worker.generateSection(request);
      },
    };
    const interrupted = await prepareArtifact(s.request({ worker: dying, sectionAttempts: 1 }));
    assert.equal(interrupted.status, 'WORKER_FAILED');
    const beforeRestart = s.store.getWork(s.work.id)!;
    assert.equal(beforeRestart.state, 'PREPARING');
    // Manual relaunch: nothing runs until the user starts the app; then the old attempt is fenced.
    const store = s.relaunch();
    store.fenceInterrupted();
    const fenced = store.getWork(s.work.id)!;
    assert.equal(fenced.state, 'RETRYING');
    assert.equal(fenced.requirement_revision_id, 'synthetic-report-v1');
    assert.equal(fenced.current_attempt_id, null);
    s.calls.length = 0;
    const outcome = await prepareArtifact(s.request({ store }));
    assert.equal(outcome.status, 'PUBLISHED');
    assert.deepEqual(s.calls, ['pdf-position', 'comparison', 'conclusion']);
    const done = store.getWork(s.work.id)!;
    assert.equal(done.state, 'PREPARED_PRIVATE');
    assert.equal(done.next_action, 'REVIEW_OR_SUBMIT_PER_POLICY');
    assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM attempts WHERE work_id=? AND active=1').get(s.work.id)?.n, 0);
    const latest = store.latestArtifact(s.work.id)!;
    if (outcome.status === 'PUBLISHED') assert.equal(latest.sha256, outcome.artifact.sha256);
    // A further relaunch resolves the same immutable artifact and report.
    const again = s.relaunch();
    assert.deepEqual(again.reconcile(), { quarantined: 0, orphans: 0, invalidArtifacts: 0 });
    assert.equal(again.latestArtifact(s.work.id)?.sha256, latest.sha256);
    assert.equal(again.verificationReport(latest.id)?.readiness, 'PREPARED_PRIVATE');
  } finally {
    s.cleanup();
  }
});

test('renderer-unavailable-publishes-an-unknown-draft-never-prepared', async () => {
  const s = setup();
  try {
    const missing = { path: join(s.renderDirectory, 'no-such-soffice.exe'), version: '0.0.0' };
    const outcome = await prepareArtifact(s.request({ renderer: missing, renderTimeoutMs: 20000 }));
    assert.equal(outcome.status, 'PUBLISHED');
    if (outcome.status !== 'PUBLISHED') return;
    assert.equal(outcome.artifact.readiness, 'DRAFT_INCOMPLETE');
    assert.equal(outcome.report.mandatory, 'UNKNOWN');
    assert.ok(outcome.report.unresolved.includes('render'));
    assert.match(outcome.report.render[0].detail, /RENDER_FAILED/);
    assert.equal(s.store.getWork(s.work.id)?.state, 'DRAFT_INCOMPLETE');
  } finally {
    s.cleanup();
  }
});

test('verification-error-releases-the-attempt-and-resumes-without-regeneration', needsRenderer, async () => {
  const s = setup();
  try {
    // The scratch directory cannot be created (its parent is a regular file): an unexpected error after VERIFYING began.
    const blocker = join(s.renderDirectory, 'a-regular-file');
    writeFileSync(blocker, 'x');
    const failed = await prepareArtifact(s.request({ renderDirectory: join(blocker, 'scratch') }));
    assert.equal(failed.status, 'VERIFICATION_ERROR');
    const generated = s.calls.length;
    assert.equal(generated, 5);
    // The attempt was released under its fence: runnable again, nothing stuck in VERIFYING, nothing published.
    const work = s.store.getWork(s.work.id)!;
    assert.equal(work.state, 'RETRYING');
    assert.equal(work.current_attempt_id, null);
    assert.equal(work.next_action, 'RETRY_VERIFICATION');
    assert.equal(s.store.artifacts(s.work.id).length, 0);
    const outcome = await prepareArtifact(s.request());
    assert.equal(outcome.status, 'PUBLISHED');
    assert.equal(s.calls.length, generated, 'verification retry regenerates no section');
    assert.equal(s.store.getWork(s.work.id)?.state, 'PREPARED_PRIVATE');
  } finally {
    s.cleanup();
  }
});
