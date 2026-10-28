import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, openSync, fsyncSync, closeSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { AttemptFence } from '../../../../packages/contracts/src/index.ts';

interface WorkRow { id: string; requirement_revision_id: string; current_attempt_id: string | null; attempt_seq: number; ownership_epoch: number }
interface ArtifactRow { id: string; sha256: string; path: string }
const now = () => new Date().toISOString();
export class Store {
  db: DatabaseSync;
  root: string;
  closed = false;
  constructor(root: string, profileId: string) {
    this.root = root;
    mkdirSync(root, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(root, 'engine.sqlite'));
    try {
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;');
      const version = this.schemaVersion();
      if (version === 0) this.transaction(() => {
        this.db.exec(readFileSync(new URL('./migrations/001-initial.sql', import.meta.url), 'utf8'));
        this.db.prepare('INSERT INTO profile VALUES (?,1)').run(profileId);
      });
      if (this.schemaVersion() !== 1) throw new Error('UNSUPPORTED_SCHEMA');
      if (this.db.prepare('SELECT id FROM profile').get()?.id !== profileId) throw new Error('PROFILE_MISMATCH');
    } catch (error) { this.close(); throw error; }
  }
  close() { if (!this.closed) { this.db.close(); this.closed = true; } }
  schemaVersion() { return Number(this.db.prepare('PRAGMA user_version').get()?.user_version); }
  journalMode() { return this.db.prepare('PRAGMA journal_mode').get()?.journal_mode; }
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  createProject(id: string) { this.db.prepare('INSERT INTO projects VALUES (?,(SELECT id FROM profile),?)').run(id, now()); }
  createRevision(project: string, revision: string) { this.db.prepare('INSERT INTO revisions VALUES (?,?,?)').run(revision, project, now()); }
  enqueueWork(project: string, revision: string, action = 'prepare'): WorkRow {
    if (!this.db.prepare('SELECT id FROM revisions WHERE id=? AND project_id=?').get(revision, project)) throw new Error('REVISION_SCOPE');
    this.db.prepare('INSERT INTO work_orders(id,project_id,requirement_revision_id,action,created_at) VALUES (?,?,?,?,?) ON CONFLICT(project_id,requirement_revision_id,action) DO NOTHING').run(randomUUID(), project, revision, action, now());
    return this.db.prepare('SELECT * FROM work_orders WHERE project_id=? AND requirement_revision_id=? AND action=?').get(project, revision, action) as unknown as WorkRow;
  }
  getWork(id: string) { return this.db.prepare('SELECT * FROM work_orders WHERE id=?').get(id) as unknown as WorkRow | undefined; }
  beginAttempt(workId: string): AttemptFence {
    return this.transaction(() => {
      const work = this.getWork(workId);
      if (!work) throw new Error('NOT_FOUND');
      const attemptId = randomUUID(), attemptSeq = work.attempt_seq + 1;
      this.db.prepare('INSERT INTO attempts VALUES (?,?,?,?)').run(attemptId, workId, attemptSeq, now());
      this.db.prepare("UPDATE work_orders SET current_attempt_id=?, attempt_seq=?, state='PREPARING' WHERE id=?").run(attemptId, attemptSeq, workId);
      return { workId, attemptId, attemptSeq, requirementRevisionId: work.requirement_revision_id, ownershipEpoch: work.ownership_epoch };
    });
  }
  guard(f: AttemptFence) {
    const w = this.getWork(f.workId);
    if (!w || w.current_attempt_id !== f.attemptId || w.attempt_seq !== f.attemptSeq || w.requirement_revision_id !== f.requirementRevisionId || w.ownership_epoch !== f.ownershipEpoch) throw new Error('STALE_ATTEMPT');
  }
  fenceInterrupted() { this.db.exec('UPDATE work_orders SET current_attempt_id=NULL, attempt_seq=attempt_seq+1 WHERE current_attempt_id IS NOT NULL'); }
  takeOver(workId: string) { this.db.prepare("UPDATE work_orders SET ownership_epoch=ownership_epoch+1, attempt_seq=attempt_seq+1, current_attempt_id=NULL, state='PAUSED' WHERE id=?").run(workId); }
  checkpoint(f: AttemptFence, payload: unknown) { return this.record('checkpoints', f, payload); }
  event(f: AttemptFence, payload: unknown) { return this.record('events', f, payload); }
  private record(table: 'events' | 'checkpoints', f: AttemptFence, payload: unknown) {
    return this.transaction(() => {
      this.guard(f); const id = randomUUID();
      this.db.prepare(`INSERT INTO ${table} VALUES (?,?,?,?,?)`).run(id, f.workId, f.attemptId, JSON.stringify(payload), now());
      return id;
    });
  }
  stageCandidate(f: AttemptFence, bytes: Uint8Array) {
    this.guard(f);
    const id = randomUUID(), hash = createHash('sha256').update(bytes).digest('hex');
    const dir = join(this.root, 'candidates'); mkdirSync(dir, { recursive: true });
    const file = join(dir, id); writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 });
    const fd = openSync(file, 'r+'); try { fsyncSync(fd); } finally { closeSync(fd); }
    this.transaction(() => { this.guard(f); this.db.prepare("INSERT INTO publication_journal VALUES (?,?,?,?, 'STAGED',?)").run(id, f.workId, JSON.stringify(f), hash, now()); });
    return { id, sha256: hash, path: file };
  }
  publishCandidate(f: AttemptFence, bytes: Uint8Array): ArtifactRow {
    const staged = this.stageCandidate(f, bytes);
    const dir = join(this.root, 'artifacts'); mkdirSync(dir, { recursive: true });
    const final = join(dir, staged.id);
    return this.transaction(() => {
      this.guard(f); renameSync(staged.path, final);
      this.db.prepare("INSERT INTO artifacts VALUES (?,?,?,?,'DRAFT_INCOMPLETE',?)").run(staged.id, f.workId, staged.sha256, final, now());
      this.db.prepare("UPDATE publication_journal SET phase='COMMITTED' WHERE id=?").run(staged.id);
      return { ...staged, path: final };
    });
  }
  artifacts(workId: string) { return this.db.prepare('SELECT * FROM artifacts WHERE work_id=?').all(workId) as unknown as ArtifactRow[]; }
  reconcile() {
    let quarantined = 0;
    for (const row of this.db.prepare("SELECT id FROM publication_journal WHERE phase='STAGED'").all()) {
      // Never adopt a possibly stale interrupted publication. Retain bytes for later review.
      const id = String(row.id), target = join(this.root, 'quarantine'); mkdirSync(target, { recursive: true });
      for (const dir of ['candidates', 'artifacts']) {
        const source = join(this.root, dir, id);
        if (existsSync(source)) renameSync(source, join(target, id));
      }
      this.db.prepare("UPDATE publication_journal SET phase='QUARANTINED' WHERE id=?").run(id); quarantined++;
    }
    return { quarantined };
  }
}
