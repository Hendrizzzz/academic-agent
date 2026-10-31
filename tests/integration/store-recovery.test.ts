import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync, renameSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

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
    assert.equal(reopened.schemaVersion(), 5);
    reopened.close();
  } finally { f.cleanup(); }
});
test('claim-does-not-replace-active-attempt', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision');
    const first = f.store.beginAttempt(work.id);
    assert.throws(() => f.store.beginAttempt(work.id), /ACTIVE_ATTEMPT/);
    assert.equal(f.store.getWork(work.id)?.attempt_seq, first.attemptSeq);
    const saved = f.store.checkpoint(first, { completedSteps: ['understand'], nextAction: 'write' });
    const sibling = f.store.enqueueWork('project', 'revision', 'revise');
    assert.throws(() => f.store.beginAttempt(sibling.id), /ACTIVE_ATTEMPT/);
    f.store.takeOver(work.id);
    const audit = f.store.db.prepare("SELECT payload FROM events WHERE work_id=? AND json_extract(payload,'$.reason')='USER_TAKEOVER'").get(work.id);
    assert.deepEqual(JSON.parse(String(audit?.payload)), { actor: 'user', prior: 'PREPARING', next: 'PAUSED', reason: 'USER_TAKEOVER', checkpointId: saved });
    assert.throws(() => f.store.beginAttempt(work.id), /INVALID_TRANSITION/);
    assert.throws(() => f.store.checkpoint(first, {}), /STALE_ATTEMPT/);
    assert.equal(f.store.beginAttempt(sibling.id).attemptSeq, 1);
  } finally { f.cleanup(); }
});
test('takeover-without-attempt-is-audited-and-repeat-preserves-resume-state', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision');
    f.store.takeOver(work.id);
    f.store.takeOver(work.id);
    const row = f.store.db.prepare('SELECT * FROM work_orders WHERE id=?').get(work.id)!;
    assert.equal(row.state, 'PAUSED');
    assert.equal(row.resume_state, 'READY_TO_PREPARE');
    assert.equal(row.ownership_epoch, 2);
    const events = f.store.db.prepare('SELECT attempt_id,payload FROM events WHERE work_id=? ORDER BY rowid').all(work.id);
    assert.equal(events.length, 2);
    assert.equal(events[0]?.attempt_id, null); // no fictional execution attempt
    assert.deepEqual(JSON.parse(String(events[0]?.payload)), { actor: 'user', prior: 'READY_TO_PREPARE', next: 'PAUSED', reason: 'USER_TAKEOVER', checkpointId: null });
    assert.equal(JSON.parse(String(events[1]?.payload)).prior, 'PAUSED');
  } finally { f.cleanup(); }
});
test('restart-fences-inconsistent-terminal-and-orphan-claims-without-resuming-them', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const checkpoint = f.store.checkpoint(attempt, { retained: true });
    f.store.db.prepare("UPDATE work_orders SET state='CANCELLED' WHERE id=?").run(work.id);
    f.store.fenceInterrupted();
    assert.equal(f.store.getWork(work.id)?.state, 'CANCELLED');
    assert.equal(f.store.getWork(work.id)?.current_attempt_id, null);
    assert.equal(f.store.db.prepare('SELECT active FROM attempts WHERE id=?').get(attempt.attemptId)?.active, 0);
    assert.deepEqual(f.store.getCheckpoint(checkpoint)?.data, { retained: true });
    assert.throws(() => f.store.checkpoint(attempt, {}), /STALE_ATTEMPT/);
    const sibling = f.store.enqueueWork('project', 'revision', 'revise'), orphan = f.store.beginAttempt(sibling.id);
    f.store.db.prepare("UPDATE work_orders SET current_attempt_id=NULL,state='PAUSED',resume_state='PREPARING' WHERE id=?").run(sibling.id);
    f.store.fenceInterrupted();
    assert.equal(f.store.getWork(sibling.id)?.state, 'PAUSED');
    assert.equal(f.store.db.prepare('SELECT active FROM attempts WHERE id=?').get(orphan.attemptId)?.active, 0);
    const later = f.store.enqueueWork('project', 'revision', 'later');
    assert.ok(f.store.beginAttempt(later.id));
  } finally { f.cleanup(); }
});
test('automatic-sqlite-rollback-preserves-the-original-transaction-error', () => {
  const f = fixture();
  try {
    f.store.db.exec("CREATE TRIGGER rollback_project BEFORE INSERT ON projects BEGIN SELECT RAISE(ROLLBACK,'ORIGINAL_SQLITE_FAILURE'); END;");
    assert.throws(() => f.store.transaction(() => f.store.createProject('fail')), /ORIGINAL_SQLITE_FAILURE/);
    f.store.db.exec('DROP TRIGGER rollback_project');
    f.store.transaction(() => f.store.createProject('after'));
    assert.ok(f.store.getProject('after'));
  } finally { f.cleanup(); }
});
test('startup-refuses-a-database-that-did-not-enter-wal-mode', t => {
  const root = mkdtempSync(join(tmpdir(), 'academic-no-wal-'));
  const exec = DatabaseSync.prototype.exec;
  t.mock.method(DatabaseSync.prototype, 'exec', function(this: DatabaseSync, sql: string) {
    return exec.call(this, sql.replace('journal_mode=WAL', 'journal_mode=DELETE'));
  });
  let accepted: Store | undefined;
  try { assert.throws(() => { accepted = new Store(root, 'test-profile'); }, /WAL_UNAVAILABLE/); }
  finally { accepted?.close(); t.mock.restoreAll(); rmSync(root, { recursive: true, force: true }); }
});
test('rollback-failure-closes-store-and-preserves-original-error', t => {
  const f = fixture(), original = new Error('ORIGINAL_OPERATION_FAILURE');
  const exec = f.store.db.exec.bind(f.store.db);
  t.mock.method(f.store.db, 'exec', (sql: string) => {
    if (sql === 'ROLLBACK') throw new Error('SECONDARY_ROLLBACK_FAILURE');
    exec(sql);
  });
  try {
    assert.throws(() => f.store.transaction(() => { throw original; }), error => error === original);
    assert.equal(f.store.closed, true);
  } finally { t.mock.restoreAll(); f.cleanup(); }
});
test('cancelled-and-invalid-state-cannot-dispatch', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision');
    assert.throws(() => f.store.db.prepare("UPDATE work_orders SET state='invented' WHERE id=?").run(work.id));
    f.store.db.prepare("UPDATE work_orders SET state='CANCELLED' WHERE id=?").run(work.id);
    assert.throws(() => f.store.beginAttempt(work.id), /INVALID_TRANSITION/);
    assert.equal(f.store.getWork(work.id)?.attempt_seq, 0);
  } finally { f.cleanup(); }
});
test('scoped-records-and-immutable-requirements-reopen', () => {
  const f = fixture();
  try {
    const source = {
      identity: { kind: 'import' as const, importId: 'packet-1', originLabel: 'synthetic test' },
      url: null, snapshot: { path: 'sources/packet.txt', sha256: 'a'.repeat(64) },
      observedAt: '2026-10-29T00:00:00Z', permission: 'AUTHORIZED_IMPORT',
      freshness: 'SNAPSHOT', pagination: { complete: true }, coverage: ['attachment'], parentIds: [],
    };
    const observation = f.store.ingestObservation(source);
    assert.equal(f.store.ingestObservation(source).id, observation.id);
    const later = f.store.ingestObservation({ ...source, observedAt: '2026-10-30T00:00:00Z', coverage: ['attachment', 'instructions'] });
    assert.notEqual(later.id, observation.id); // same content does not erase changed coverage/freshness
    const requirement = {
      origin: 'formal' as const, observationIds: [observation.id], sourceSpans: [{ observationId: observation.id, page: 1 }],
      criteria: ['editable document'], due: { instant: null, dateOnly: '2026-11-01', timeZone: 'Asia/Manila' },
      confidence: 1, conflicts: [], policyRequirements: [], humanRequirements: [],
    };
    f.store.createRevision('project', 'detailed', requirement);
    assert.throws(() => f.store.createRevision('project', 'detailed', requirement));
    assert.throws(() => f.store.db.prepare("UPDATE revisions SET payload='{}' WHERE id='detailed'").run(), /IMMUTABLE_REVISION/);
    const w = f.store.enqueueWork('project', 'detailed');
    const attempt = f.store.beginAttempt(w.id);
    const checkpointId = f.store.checkpoint(attempt, { completedSteps: ['read'], files: [], nextAction: 'write' });
    f.store.close();
    const reopened = new Store(f.root, 'test-profile');
    try {
      assert.deepEqual(reopened.getRevision('detailed')?.data, requirement);
      assert.deepEqual(reopened.getObservation(observation.id)?.data, source);
      assert.equal(reopened.getObservation(observation.id)?.profileId, 'test-profile');
      assert.equal(reopened.getCheckpoint(checkpointId)?.fence.attemptSeq, attempt.attemptSeq);
      assert.equal(reopened.getCheckpoint(checkpointId)?.fence.ownershipEpoch, 0);
      assert.equal(reopened.getWork(w.id)?.schema_version, 2);
      assert.ok(reopened.getWork(w.id)?.updated_at);
    } finally { reopened.close(); }
  } finally { f.cleanup(); }
});
test('v1-upgrade-preserves-existing-checkpoint-and-fences-claims', () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-migrate-'));
  const old = new DatabaseSync(join(root, 'engine.sqlite'));
  old.exec(readFileSync(new URL('../../apps/agent/src/store/migrations/001-initial.sql', import.meta.url), 'utf8'));
  old.exec(`INSERT INTO profile VALUES ('legacy',1);
    INSERT INTO projects VALUES ('p','legacy','2026-10-28T00:00:00Z');
    INSERT INTO revisions VALUES ('r','p','2026-10-28T00:00:00Z');
    INSERT INTO work_orders VALUES ('w','p','r','prepare','PREPARING','a',1,0,'2026-10-28T00:00:00Z');
    INSERT INTO attempts VALUES ('a','w',1,'2026-10-28T00:00:00Z');
    INSERT INTO checkpoints VALUES ('c','w','a','{"nextAction":"write"}','2026-10-28T00:00:00Z');`);
  old.close();
  const upgraded = new Store(root, 'legacy');
  try {
    assert.equal(upgraded.schemaVersion(), 5);
    assert.equal(upgraded.getWork('w')?.current_attempt_id, 'a');
    assert.throws(() => upgraded.beginAttempt('w'), /ACTIVE_ATTEMPT/);
    assert.deepEqual(upgraded.getCheckpoint('c')?.data, { nextAction: 'write' });
    assert.equal(upgraded.getCheckpoint('c')?.fence.ownershipEpoch, null);
    upgraded.fenceInterrupted();
    assert.equal(upgraded.getWork('w')?.state, 'RETRYING');
    assert.ok(upgraded.beginAttempt('w').attemptSeq > 1);
  } finally { upgraded.close(); rmSync(root, { recursive: true, force: true }); }
});
test('v2-upgrade-preserves-existing-audit-events', () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-migrate-v2-'));
  const old = new DatabaseSync(join(root, 'engine.sqlite'));
  old.exec(readFileSync(new URL('../../apps/agent/src/store/migrations/001-initial.sql', import.meta.url), 'utf8'));
  old.exec(`INSERT INTO profile VALUES ('legacy',1);
    INSERT INTO projects VALUES ('p','legacy','2026-10-28T00:00:00Z');
    INSERT INTO revisions VALUES ('r','p','2026-10-28T00:00:00Z');
    INSERT INTO work_orders VALUES ('w','p','r','prepare','PREPARING','a',1,0,'2026-10-28T00:00:00Z');
    INSERT INTO attempts VALUES ('a','w',1,'2026-10-28T00:00:00Z');
    INSERT INTO events VALUES ('e','w','a','{"preserved":true}','2026-10-28T00:00:00Z');`);
  old.exec(readFileSync(new URL('../../apps/agent/src/store/migrations/002-compatible-records.sql', import.meta.url), 'utf8'));
  const before = old.prepare('SELECT * FROM events').get(); old.close();
  const next = new Store(root, 'legacy');
  try {
    assert.equal(next.schemaVersion(), 5);
    assert.deepEqual(next.db.prepare('SELECT * FROM events WHERE id=?').get('e'), before);
    next.takeOver('w');
    assert.equal(next.db.prepare('SELECT COUNT(*) AS n FROM events').get()?.n, 2);
    assert.deepEqual(next.db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally { next.close(); rmSync(root, { recursive: true, force: true }); }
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
test('cross-profile-record-lookups-do-not-return-other-profile-data', () => {
  const f = fixture(), root = mkdtempSync(join(tmpdir(), 'academic-other-profile-'));
  const other = new Store(root, 'other-profile');
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const checkpoint = f.store.checkpoint(attempt, { private: true });
    assert.equal(other.getProject('project'), undefined);
    assert.equal(other.getRevision('revision'), undefined);
    assert.equal(other.getWork(work.id), undefined);
    assert.equal(other.getCheckpoint(checkpoint), undefined);
    assert.deepEqual(other.artifacts(work.id), []);
  } finally { other.close(); rmSync(root, { recursive: true, force: true }); f.cleanup(); }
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
test('publication-db-failure-after-rename-reconciles-without-phantom', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const prior = f.store.publishCandidate(attempt, Buffer.from('prior'));
    f.store.db.exec("CREATE TRIGGER fail_publish BEFORE INSERT ON artifacts BEGIN SELECT RAISE(ABORT,'INJECTED_DB_FAILURE'); END;");
    assert.throws(() => f.store.publishCandidate(attempt, Buffer.from('interrupted')), /INJECTED_DB_FAILURE/);
    f.store.db.exec('DROP TRIGGER fail_publish');
    assert.equal(f.store.reconcile().quarantined, 1);
    assert.equal(f.store.artifacts(work.id).length, 1);
    assert.equal(readFileSync(prior.path, 'utf8'), 'prior');
    assert.equal(f.store.reconcile().quarantined, 0);
  } finally { f.cleanup(); }
});
test('orphan-candidate-and-corrupt-committed-artifact-detected', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const artifact = f.store.publishCandidate(attempt, Buffer.from('original'));
    f.store.db.exec("CREATE TRIGGER fail_journal BEFORE INSERT ON publication_journal BEGIN SELECT RAISE(ABORT,'INJECTED_JOURNAL_FAILURE'); END;");
    assert.throws(() => f.store.stageCandidate(attempt, Buffer.from('orphan')), /INJECTED_JOURNAL_FAILURE/);
    f.store.db.exec('DROP TRIGGER fail_journal');
    writeFileSync(artifact.path, 'corrupt');
    const result = f.store.reconcile();
    assert.equal(result.orphans, 1); assert.equal(result.invalidArtifacts, 1);
    assert.equal(f.store.artifacts(work.id).length, 0);
    assert.equal(readdirSync(join(f.root, 'candidates')).length, 0);
    assert.equal(readFileSync(artifact.path, 'utf8'), 'corrupt'); // retained for inspection
    assert.equal(f.store.db.prepare('SELECT integrity_status FROM artifacts WHERE id=?').get(artifact.id)?.integrity_status, 'HASH_MISMATCH');
  } finally { f.cleanup(); }
});
test('filesystem-path-failure-retains-prior-version', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const prior = f.store.publishCandidate(attempt, Buffer.from('prior'));
    renameSync(join(f.root, 'candidates'), join(f.root, 'old-candidates'));
    writeFileSync(join(f.root, 'candidates'), 'not a directory');
    assert.throws(() => f.store.publishCandidate(attempt, Buffer.from('next')));
    assert.equal(readFileSync(prior.path, 'utf8'), 'prior');
    assert.equal(f.store.artifacts(work.id).length, 1);
  } finally { f.cleanup(); }
});
test('journal-id-cannot-escape-profile-and-missing-file-is-not-published', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const prior = f.store.publishCandidate(attempt, Buffer.from('prior'));
    rmSync(prior.path);
    assert.equal(f.store.reconcile().invalidArtifacts, 1);
    assert.equal(f.store.artifacts(work.id).length, 0);
    f.store.db.prepare("INSERT INTO publication_journal(id,work_id,fence,sha256,phase,created_at) VALUES (?,?,?,?,'STAGED',?)").run('../outside', work.id, JSON.stringify(attempt), '0'.repeat(64), new Date().toISOString());
    assert.throws(() => f.store.reconcile(), /INVALID_JOURNAL_ID/);
  } finally { f.cleanup(); }
});
test('quarantine-move-survives-journal-update-failure-with-association', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const candidate = f.store.stageCandidate(attempt, Buffer.from('retained draft'));
    f.store.db.exec("CREATE TRIGGER fail_quarantine BEFORE UPDATE ON publication_journal BEGIN SELECT RAISE(ABORT,'QUARANTINE_DB_FAILURE'); END;");
    assert.throws(() => f.store.reconcile(), /QUARANTINE_DB_FAILURE/);
    f.store.db.exec('DROP TRIGGER fail_quarantine');
    f.store.close();
    const next = new Store(f.root, 'test-profile');
    try {
      next.reconcile();
      const row = next.db.prepare('SELECT phase,quarantine_path FROM publication_journal WHERE id=?').get(candidate.id)!;
      assert.equal(row.phase, 'QUARANTINED');
      assert.equal(typeof row.quarantine_path, 'string');
      assert.equal(readFileSync(String(row.quarantine_path), 'utf8'), 'retained draft');
      assert.equal(next.reconcile().quarantined, 0);
    } finally { next.close(); }
  } finally { f.cleanup(); }
});
test('orphan-retention-is-indexed-without-deleting-bytes', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    f.store.stageCandidate(attempt, Buffer.from('known'));
    writeFileSync(join(f.root, 'candidates', 'orphan'), 'orphan bytes');
    assert.equal(f.store.reconcile().orphans, 1);
    const rows = f.store.db.prepare('SELECT retained_path,phase FROM retained_files WHERE journal_id IS NULL').all();
    assert.equal(rows.length, 1); assert.equal(rows[0]?.phase, 'RETAINED');
    assert.equal(readFileSync(String(rows[0]?.retained_path), 'utf8'), 'orphan bytes');
  } finally { f.cleanup(); }
});
test('pre-index-quarantine-bytes-are-inventoried-with-unknown-origin', () => {
  const f = fixture();
  try {
    f.store.reconcile();
    const path = join(f.root, 'quarantine', 'old-retained-draft');
    mkdirSync(join(f.root, 'quarantine'), { recursive: true });
    writeFileSync(path, 'legacy retained bytes');
    f.store.reconcile(); f.store.reconcile();
    const rows = f.store.db.prepare('SELECT * FROM retained_files WHERE retained_path=?').all(path);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.source_path, null);
    assert.equal(rows[0]?.phase, 'RETAINED');
    assert.equal(readFileSync(path, 'utf8'), 'legacy retained bytes');
  } finally { f.cleanup(); }
});
test('retention-plan-recovers-a-move-before-bookkeeping-commit', () => {
  const f = fixture();
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const candidate = f.store.stageCandidate(attempt, Buffer.from('recover association'));
    f.store.db.exec("CREATE TRIGGER fail_retention BEFORE UPDATE ON retained_files BEGIN SELECT RAISE(ABORT,'RETENTION_DB_FAILURE'); END;");
    assert.throws(() => f.store.reconcile(), /RETENTION_DB_FAILURE/);
    f.store.db.exec('DROP TRIGGER fail_retention');
    assert.equal(f.store.db.prepare('SELECT phase FROM retained_files').get()?.phase, 'PLANNED');
    f.store.reconcile();
    const row = f.store.db.prepare('SELECT quarantine_path FROM publication_journal WHERE id=?').get(candidate.id)!;
    assert.equal(readFileSync(String(row.quarantine_path), 'utf8'), 'recover association');
    assert.equal(f.store.db.prepare('SELECT phase FROM retained_files').get()?.phase, 'RETAINED');
  } finally { f.cleanup(); }
});
test('transient-rename-locks-retry-and-permanent-lock-retains-prior-artifact', t => {
  const f = fixture(), rename = fs.renameSync;
  try {
    const work = f.store.enqueueWork('project', 'revision'), attempt = f.store.beginAttempt(work.id);
    const prior = f.store.publishCandidate(attempt, Buffer.from('prior'));
    let failures = 2;
    t.mock.method(fs, 'renameSync', (...args: Parameters<typeof rename>) => {
      if (failures-- > 0) throw Object.assign(new Error('synthetic file lock'), { code: 'EBUSY' });
      return rename(...args);
    });
    syncBuiltinESMExports();
    assert.equal(readFileSync(f.store.publishCandidate(attempt, Buffer.from('after lock')).path, 'utf8'), 'after lock');
    failures = 100;
    assert.throws(() => f.store.publishCandidate(attempt, Buffer.from('locked')), /synthetic file lock/);
    assert.equal(readFileSync(prior.path, 'utf8'), 'prior');
    t.mock.restoreAll(); syncBuiltinESMExports();
    assert.equal(f.store.reconcile().quarantined, 1);
  } finally { t.mock.restoreAll(); syncBuiltinESMExports(); f.cleanup(); }
});
