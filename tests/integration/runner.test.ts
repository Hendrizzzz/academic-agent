import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';
import { runCandidate } from '../../apps/agent/src/workers/shared/runner.ts';
import type { RunRequest, SectionWorker } from '../../apps/agent/src/workers/shared/runner.ts';
import { packetFixture, references, expected } from '../fixtures/opencode/candidate-packet.ts';
import { candidateStore, loadCandidate } from '../../apps/agent/src/documents/candidate-io.ts';
import { candidateContextFromPacket } from '../../apps/agent/src/documents/candidate-context.ts';

const profile = 'runner-profile';

test('a worker returning valid text after cancellation cannot checkpoint it', async (t) => {
  const s = setup();
  t.after(s.cleanup);
  const result = await runCandidate(s.request({
    sectionAttempts: 1,
    sectionTimeoutMs: 10,
    worker: {
      async generateSection(request) {
        await new Promise<void>((resolve) => request.signal.addEventListener('abort', () => resolve(), { once: true }));
        return s.worker.generateSection(request);
      },
    },
  }));
  assert.equal(result.status, 'WORKER_FAILED');
  assert.equal(result.code, 'WORKER_TIMEOUT');
  assert.deepEqual(result.completedSectionIds, []);
});

test('a rejected section prompts a scoped correction on retry', async (t) => {
  const s = setup();
  t.after(s.cleanup);
  const feedback: (string | undefined)[] = [];
  const result = await runCandidate(s.request({
    worker: {
      async generateSection(request) {
        feedback.push(request.correction);
        if (feedback.length === 1) return { markdown: '', references };
        return s.worker.generateSection(request);
      },
    },
  }));
  assert.equal(result.status, 'CANDIDATE_COMPLETE');
  assert.equal(feedback[0], undefined);
  assert.match(feedback[1] ?? '', /heading/);
  assert.equal(feedback[2], undefined);
});

function setup() {
  const storeRoot = mkdtempSync(join(tmpdir(), 'academic-runner-store-'));
  let store = new Store(storeRoot, profile);
  store.createProject('project');
  store.createRevision('project', 'synthetic-report-v1');
  const work = store.enqueueWork('project', 'synthetic-report-v1');
  const f = packetFixture(work.id);
  const answers = new Map<string, string>(f.sections.map((section: any) => [section.id, section.markdown]));
  const calls: string[] = [];
  const worker: SectionWorker = {
    async generateSection(request) {
      calls.push(request.sectionId);
      return { markdown: answers.get(request.sectionId)!, references };
    },
  };
  const request = (overrides: Partial<RunRequest> = {}): RunRequest => ({
    store,
    profileRoot: f.root,
    workId: work.id,
    route: f.route,
    recheckRoute: () => f.route,
    packet: f.packet,
    packetSource: 'SANITIZED_FIXTURE',
    plan: { requirementRevisionId: 'synthetic-report-v1', outline: f.outline },
    worker,
    ...overrides,
  });
  return {
    f,
    work,
    calls,
    answers,
    worker,
    request,
    reopen: () => {
      store.close();
      store = new Store(storeRoot, profile);
      return store;
    },
    get store() {
      return store;
    },
    cleanup() {
      store.close();
      rmSync(storeRoot, { recursive: true, force: true });
      f.dispose();
    },
  };
}

test('runner-completes-every-section-with-fenced-checkpoints', async () => {
  const s = setup();
  try {
    const outcome = await runCandidate(s.request());
    assert.equal(outcome.status, 'CANDIDATE_COMPLETE');
    assert.deepEqual(s.calls, s.f.outline.map((section: any) => section.id));
    const context = candidateContextFromPacket(s.f.packet, { requirementRevisionId: 'synthetic-report-v1', outline: s.f.outline }, 'SANITIZED_FIXTURE');
    const state = loadCandidate(candidateStore(s.f.root, s.work.id), context)!;
    assert.equal(state.complete, true);
    assert.equal(state.content, expected.toString('utf8'));
    const work = s.store.getWork(s.work.id)!;
    assert.equal(work.attempt_seq, 1);
    assert.equal(work.state, 'PREPARING');
  } finally {
    s.cleanup();
  }
});

test('runner-refuses-a-packet-for-another-work-order', async () => {
  const s = setup();
  try {
    const other = s.store.enqueueWork('project', 'synthetic-report-v1', 'revise');
    await assert.rejects(runCandidate(s.request({ workId: other.id })), /PACKET_WORK_ORDER_MISMATCH/);
    assert.equal(s.store.getWork(other.id)?.attempt_seq, 0);
    assert.deepEqual(s.calls, []);
  } finally {
    s.cleanup();
  }
});

test('route-not-current-blocks-before-any-claim-or-dispatch', async () => {
  const s = setup();
  try {
    const expired = { ...s.f.route, expiresAt: new Date(Date.now() - 1000).toISOString() };
    for (const recheckRoute of [
      () => expired as never,
      () => ({ ...s.f.route, id: 'another-route' }) as never,
      () => ({ status: 'BLOCKED', reason: 'UNKNOWN_COST' }) as never,
    ])
      assert.deepEqual(await runCandidate(s.request({ recheckRoute })), {
        status: 'WAITING_MODEL',
        reason: 'ROUTE_NOT_CURRENT',
      });
    assert.deepEqual(s.calls, []);
    assert.equal(s.store.getWork(s.work.id)?.attempt_seq, 0);
    assert.equal(s.store.getWork(s.work.id)?.state, 'READY_TO_PREPARE');
    // A fixture packet is not accepted as live input.
    await assert.rejects(runCandidate(s.request({ packetSource: 'LIVE_METADATA' })), /FIXTURE_PACKET/);
    assert.equal(s.store.getWork(s.work.id)?.attempt_seq, 0);
  } finally {
    s.cleanup();
  }
});

test('route-expiring-mid-run-parks-waiting-model-and-resumes-the-next-section', async () => {
  const s = setup();
  try {
    let current = true;
    let tripped = false;
    const worker: SectionWorker = {
      async generateSection(request) {
        s.calls.push(request.sectionId);
        if (s.calls.length === 2 && !tripped) {
          tripped = true;
          current = false;
        }
        return { markdown: s.answers.get(request.sectionId)!, references };
      },
    };
    const gated = () => (current ? s.f.route : ({ status: 'WAITING_MODEL', reason: 'MODEL_UNAVAILABLE' } as never));
    const outcome = await runCandidate(s.request({ worker, recheckRoute: gated }));
    assert.equal(outcome.status, 'WAITING_MODEL');
    assert.deepEqual(s.calls, ['context', 'text-position']);
    // The attempt is released and the work parked with intact sections and a next action.
    const parked = s.store.getWork(s.work.id)!;
    assert.equal(parked.state, 'WAITING_MODEL');
    assert.equal(parked.current_attempt_id, null);
    assert.equal(parked.next_action, 'REFRESH_ROUTE_AND_RESUME');
    // No dispatch happens until the route is eligible again; then only the remaining sections run.
    s.calls.length = 0;
    assert.equal((await runCandidate(s.request({ worker, recheckRoute: gated }))).status, 'WAITING_MODEL');
    assert.deepEqual(s.calls, []);
    current = true;
    const resumed = await runCandidate(s.request({ worker, recheckRoute: gated }));
    assert.equal(resumed.status, 'CANDIDATE_COMPLETE');
    assert.deepEqual(s.calls, ['pdf-position', 'comparison', 'conclusion']);
    assert.equal(s.store.getWork(s.work.id)?.attempt_seq, 2);
  } finally {
    s.cleanup();
  }
});

test('restart-resumes-without-redoing-sections-and-fences-the-old-attempt', async () => {
  const s = setup();
  try {
    let crashAfter = 2;
    const crashing: SectionWorker = {
      async generateSection(request) {
        if (s.calls.length === crashAfter) throw new Error('process died');
        s.calls.push(request.sectionId);
        return { markdown: s.answers.get(request.sectionId)!, references };
      },
    };
    const first = await runCandidate(s.request({ worker: crashing, sectionAttempts: 1 }));
    assert.equal(first.status, 'WORKER_FAILED');
    if (first.status !== 'WORKER_FAILED') return;
    assert.deepEqual(first.completedSectionIds, ['context', 'text-position']);
    const oldFence = first.fence;
    // Engine restart: reopen the store, fence the interrupted attempt, run again.
    const store = s.reopen();
    store.fenceInterrupted();
    assert.equal(store.getWork(s.work.id)?.state, 'RETRYING');
    assert.throws(() => store.checkpoint(oldFence, { late: true }), /STALE_ATTEMPT/);
    s.calls.length = 0;
    crashAfter = -1;
    const second = await runCandidate(s.request({ store }));
    assert.equal(second.status, 'CANDIDATE_COMPLETE');
    assert.deepEqual(s.calls, ['pdf-position', 'comparison', 'conclusion']);
    assert.ok(second.status === 'CANDIDATE_COMPLETE' && second.fence.attemptSeq > oldFence.attemptSeq);
    const context = candidateContextFromPacket(s.f.packet, { requirementRevisionId: 'synthetic-report-v1', outline: s.f.outline }, 'SANITIZED_FIXTURE');
    assert.equal(loadCandidate(candidateStore(s.f.root, s.work.id), context)?.content, expected.toString('utf8'));
  } finally {
    s.cleanup();
  }
});

test('stale-attempt-output-is-discarded-after-takeover', async () => {
  const s = setup();
  try {
    const slow: SectionWorker = {
      async generateSection(request) {
        s.calls.push(request.sectionId);
        // The student takes over while the model is still producing this section.
        if (request.sectionId === 'text-position') s.store.takeOver(s.work.id);
        return { markdown: s.answers.get(request.sectionId)!, references };
      },
    };
    const outcome = await runCandidate(s.request({ worker: slow }));
    assert.equal(outcome.status, 'STALE_ATTEMPT');
    if (outcome.status !== 'STALE_ATTEMPT') return;
    assert.deepEqual(outcome.completedSectionIds, ['context']);
    assert.equal(s.store.getWork(s.work.id)?.state, 'PAUSED');
  } finally {
    s.cleanup();
  }
});

test('invalid-worker-output-is-recorded-and-never-committed', async () => {
  const s = setup();
  try {
    const bad: SectionWorker = {
      async generateSection(request) {
        s.calls.push(request.sectionId);
        return { markdown: '## ' + request.title + '\n\n<script>alert(1)</script>\n', references };
      },
    };
    const outcome = await runCandidate(s.request({ worker: bad, sectionAttempts: 2 }));
    assert.equal(outcome.status, 'WORKER_FAILED');
    if (outcome.status !== 'WORKER_FAILED') return;
    assert.equal(outcome.code, 'RAW_HTML');
    assert.deepEqual(outcome.completedSectionIds, []);
    assert.equal(s.calls.length, 2);
  } finally {
    s.cleanup();
  }
});

test('a-hung-worker-is-aborted-by-the-section-deadline', async () => {
  const s = setup();
  try {
    const hung: SectionWorker = {
      generateSection: (request) =>
        new Promise((_, reject) => request.signal.addEventListener('abort', () => reject(new Error('aborted')))),
    };
    const started = Date.now();
    const outcome = await runCandidate(s.request({ worker: hung, sectionAttempts: 1, sectionTimeoutMs: 100 }));
    assert.ok(Date.now() - started < 3000);
    assert.equal(outcome.status, 'WORKER_FAILED');
    if (outcome.status === 'WORKER_FAILED') assert.equal(outcome.code, 'WORKER_TIMEOUT');
  } finally {
    s.cleanup();
  }
});
