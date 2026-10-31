import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'academic-views-'));
  const store = new Store(root, 'views-profile');
  store.createProject('project');
  store.createRevision('project', 'revision-1');
  return {
    store,
    root,
    cleanup() {
      store.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}

test('today-rows-list-every-work-order-with-its-newest-verified-artifact', () => {
  const f = fixture();
  try {
    const first = f.store.enqueueWork('project', 'revision-1');
    const rows = f.store.todayRows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, first.id);
    assert.equal(rows[0].state, 'READY_TO_PREPARE');
    assert.equal(rows[0].artifact_id, null);
    // Another profile's store never sees these rows.
    const other = new Store(join(f.root, 'other'), 'other-profile');
    try {
      assert.deepEqual(other.todayRows(), []);
    } finally {
      other.close();
    }
  } finally {
    f.cleanup();
  }
});

test('pause-resume-abort-are-fenced-and-guarded', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision-1');
    const fence = f.store.beginAttempt(work.id);
    f.store.pause(work.id);
    assert.equal(f.store.getWork(work.id)?.state, 'PAUSED');
    assert.throws(() => f.store.checkpoint(fence, { late: true }), /STALE_ATTEMPT/);
    assert.throws(() => f.store.pause(work.id), /INVALID_TRANSITION/);
    // Resume makes the work runnable again but never silently starts an attempt.
    f.store.resume(work.id);
    assert.equal(f.store.getWork(work.id)?.state, 'RETRYING');
    assert.throws(() => f.store.resume(work.id), /INVALID_TRANSITION/);
    const next = f.store.beginAttempt(work.id);
    assert.ok(next.attemptSeq > fence.attemptSeq);
    // Abort fences the running attempt, retains records and refuses any later claim.
    f.store.abort(work.id);
    assert.equal(f.store.getWork(work.id)?.state, 'CANCELLED');
    assert.throws(() => f.store.checkpoint(next, { late: true }), /STALE_ATTEMPT/);
    assert.throws(() => f.store.beginAttempt(work.id), /INVALID_TRANSITION/);
    assert.throws(() => f.store.abort(work.id), /INVALID_TRANSITION/);
    assert.throws(() => f.store.resume(work.id), /INVALID_TRANSITION/);
  } finally {
    f.cleanup();
  }
});

test('revision-request-creates-a-sibling-order-with-notes-and-parent', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision-1');
    const created = f.store.requestRevision(work.id, 'Tighten the conclusion and keep the table.');
    assert.notEqual(created.id, work.id);
    assert.equal(created.requirement_revision_id, 'revision-1');
    assert.equal(created.state, 'READY_TO_PREPARE');
    assert.match(created.action, /^revise-/);
    const notes = f.store.revisionNotes(created.id)!;
    assert.equal(notes.notes, 'Tighten the conclusion and keep the table.');
    assert.equal(notes.source_work_id, work.id);
    assert.equal(notes.parent_artifact_id, null);
    // The original order and its state are untouched; two requests make two siblings.
    assert.equal(f.store.getWork(work.id)?.state, 'READY_TO_PREPARE');
    const second = f.store.requestRevision(work.id, 'Add a limitations paragraph.');
    assert.notEqual(second.id, created.id);
    assert.equal(f.store.todayRows().length, 3);
    // Invalid notes and unknown work are refused.
    assert.throws(() => f.store.requestRevision(work.id, ''), /INVALID_REQUEST/);
    assert.throws(() => f.store.requestRevision(work.id, 'x'.repeat(5001)), /INVALID_REQUEST/);
    assert.throws(() => f.store.requestRevision('missing', 'notes'), /NOT_FOUND/);
  } finally {
    f.cleanup();
  }
});
