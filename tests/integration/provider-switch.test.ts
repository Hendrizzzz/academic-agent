import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { profileLocation } from '../../apps/agent/src/transport/profile.ts';
import { Store } from '../../apps/agent/src/store/database.ts';
import { dispatchWork, type BoundProvider } from '../../apps/agent/src/workers/shared/dispatch.ts';
import { packetFixture, references } from '../fixtures/opencode/candidate-packet.ts';
import { frozen, supportedReviews } from '../fixtures/artifacts/verification.ts';

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'academic-switch-'));
  const store = new Store(root, profileLocation(root).profileId);
  store.createProject('project');
  store.createRevision('project', 'synthetic-report-v1');
  const work = store.enqueueWork('project', 'synthetic-report-v1');
  const f = packetFixture(work.id, undefined, root);
  const calls: string[] = [];
  const provider = (id: string): BoundProvider => {
    const { route, packet } = f.renewFixture();
    return {
      id, route, packet, recheckRoute: () => route,
      inspect: () => ({ connected: true, cost: 'INCLUDED', termsKnown: false, context: 100000, roles: ['write', 'check'] }),
      prompt: async text => {
        const title = /Section title: "(.+)"/.exec(text)?.[1];
        calls.push(id + ':' + (title ?? 'review'));
        if (!title) return JSON.stringify(supportedReviews());
        const index = f.outline.findIndex((entry: { title: string }) => entry.title === title);
        if (id === 'first' && index === 1) throw new Error('MODEL_LIMIT');
        return f.sections[index].markdown + '\n---REFERENCES---\n' + JSON.stringify(references.references);
      },
    };
  };
  const job = {
    store, profileRoot: f.root, workId: work.id, packetSource: 'SANITIZED_FIXTURE' as const,
    title: 'Format comparison', criteria: frozen, sectionAttempts: 1,
    plan: { requirementRevisionId: 'synthetic-report-v1', outline: f.outline },
    renderDirectory: join(root, 'scratch'), renderer: { path: join(root, 'missing.exe'), version: '0.0.0' },
  };
  return { job, store, work, provider, calls, f, cleanup() {
    store.close(); f.dispose(); rmSync(root, { recursive: true, force: true });
  } };
}

test('engine-runs-queued-work and switch-keeps-completed-sections', async t => {
  const s = setup();
  t.after(s.cleanup);
  const outcome = await dispatchWork(s.job, [s.provider('second'), s.provider('first')],
    () => ({ providers: ['first', 'second'], writer: '', reviewer: 'second' }));
  assert.equal(outcome.status, 'PUBLISHED');
  assert.equal(outcome.artifact.readiness, 'DRAFT_INCOMPLETE');
  assert.equal(s.calls[0], 'first:Context and decision');
  assert.ok(s.calls[2].startsWith('second:'));
  assert.equal(s.calls.filter(value => value.endsWith(':Context and decision')).length, 1);
  assert.equal(s.calls.at(-1), 'second:review');
  assert.equal(s.store.getWork(s.work.id)?.current_attempt_id, null);
});

test('no-provider-waits-with-reason without claiming a disabled route', async t => {
  const s = setup();
  t.after(s.cleanup);
  const result = await dispatchWork(s.job, [s.provider('disabled')], () => ({ providers: [], writer: '', reviewer: '' }));
  assert.deepEqual(result, { status: 'WAITING_MODEL', reason: 'NO_VERIFIED_PROVIDER' });
  assert.equal(s.store.getWork(s.work.id)?.state, 'WAITING_MODEL');
  assert.deepEqual(s.calls, []);
});

test('revoked provider cannot dispatch another section', async t => {
  const s = setup();
  t.after(s.cleanup);
  const result = await dispatchWork(s.job, [s.provider('second')], () => ({
    providers: s.calls.length ? [] : ['second'], writer: '', reviewer: '',
  }));
  assert.equal(result.status, 'WAITING_MODEL');
  assert.equal(s.calls.length, 1);
  assert.equal(s.store.getWork(s.work.id)?.current_attempt_id, null);
});
