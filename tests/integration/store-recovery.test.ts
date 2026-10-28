import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'academic-store-'));
  const store = new Store(root, 'test-profile');
  store.createProject('project');
  store.createRevision('project', 'revision');
  return { root, store, cleanup() { store.close(); rmSync(root, { recursive: true, force: true }); } };
}
test('migration-reopens-identical-ids', () => {
  const f = fixture();
  try {
    const order = f.store.enqueueWork('project', 'revision');
    assert.equal(f.store.journalMode(), 'wal');
    f.store.close();
    const reopened = new Store(f.root, 'test-profile');
    assert.equal(reopened.getWork(order.id)?.id, order.id);
    assert.equal(reopened.getWork(order.id)?.requirement_revision_id, 'revision');
    assert.equal(reopened.schemaVersion(), 1);
    reopened.close();
  } finally { f.cleanup(); }
});
test('duplicate-enqueue-once', () => {
  const f = fixture();
  try { assert.equal(f.store.enqueueWork('project', 'revision').id, f.store.enqueueWork('project', 'revision').id); }
  finally { f.cleanup(); }
});
test('stale-attempt-cas-rejected', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision');
    const old = f.store.beginAttempt(work.id);
    f.store.checkpoint(old, { step: 'saved' });
    f.store.close();
    const next = new Store(f.root, 'test-profile');
    next.fenceInterrupted();
    assert.throws(() => next.checkpoint(old, {}), /STALE_ATTEMPT/);
    assert.throws(() => next.event(old, {}), /STALE_ATTEMPT/);
    const current = next.beginAttempt(work.id);
    next.takeOver(work.id);
    assert.throws(() => next.checkpoint(current, {}), /STALE_ATTEMPT/);
    assert.throws(() => next.event(current, {}), /STALE_ATTEMPT/);
    next.close();
  } finally { f.cleanup(); }
});
test('aborted-transaction-and-cross-profile-denial', () => {
  const f = fixture();
  try {
    assert.throws(() => f.store.transaction(() => { f.store.createProject('rolled-back'); throw new Error('abort'); }));
    assert.throws(() => f.store.createRevision('rolled-back', 'no-project'));
    f.store.close();
    assert.throws(() => new Store(f.root, 'other-profile'), /PROFILE_MISMATCH/);
  } finally { f.cleanup(); }
});
test('incomplete-journal-reconciled', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision');
    const attempt = f.store.beginAttempt(work.id);
    f.store.stageCandidate(attempt, Buffer.from('editable candidate'));
    f.store.close();
    const reopened = new Store(f.root, 'test-profile');
    reopened.fenceInterrupted();
    assert.equal(reopened.reconcile().quarantined, 1);
    assert.equal(reopened.artifacts(work.id).length, 0);
    assert.throws(() => reopened.publishCandidate(attempt, Buffer.from('late')), /STALE_ATTEMPT/);
    reopened.close();
  } finally { f.cleanup(); }
});
test('publication-preserves-prior-artifact', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision');
    const attempt = f.store.beginAttempt(work.id);
    const artifact = f.store.publishCandidate(attempt, Buffer.from('first'));
    f.store.takeOver(work.id);
    assert.throws(() => f.store.publishCandidate(attempt, Buffer.from('second')), /STALE_ATTEMPT/);
    assert.equal(f.store.artifacts(work.id)[0]?.sha256, artifact.sha256);
  } finally { f.cleanup(); }
});
