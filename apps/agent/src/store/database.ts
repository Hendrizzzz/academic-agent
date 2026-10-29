import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, openSync, fsyncSync, closeSync, existsSync, lstatSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { renameWithRetry } from './files.ts';
import type { AttemptFence, WorkOrderState, SourceObservation, ProjectContext, RequirementData, RecordEnvelope } from '../../../../packages/contracts/src/index.ts';

interface WorkRow { id: string; project_id: string; profile_id: string; requirement_revision_id: string; current_attempt_id: string | null; attempt_seq: number; ownership_epoch: number; state: WorkOrderState; schema_version: number; updated_at: string; retry_at: string | null; resume_state: WorkOrderState | null; next_action: string | null }
interface ArtifactRow { id: string; sha256: string; path: string }
const now = () => new Date().toISOString();
export class Store {
  db: DatabaseSync;
  root: string;
  profileId: string;
  closed = false;
  constructor(root: string, profileId: string) {
    this.root = root;
    this.profileId = profileId;
    mkdirSync(root, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(root, 'engine.sqlite'));
    try {
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;');
      if (this.journalMode() !== 'wal') throw new Error('WAL_UNAVAILABLE');
      const version = this.schemaVersion();
      if (version === 0) this.transaction(() => {
        this.db.exec(readFileSync(new URL('./migrations/001-initial.sql', import.meta.url), 'utf8'));
        this.db.prepare('INSERT INTO profile VALUES (?,1)').run(profileId);
      });
      if (this.db.prepare('SELECT id FROM profile').get()?.id !== profileId) throw new Error('PROFILE_MISMATCH');
      if (this.schemaVersion() === 1) this.transaction(() => this.db.exec(readFileSync(new URL('./migrations/002-compatible-records.sql', import.meta.url), 'utf8')));
      if (this.schemaVersion() === 2) this.transaction(() => this.db.exec(readFileSync(new URL('./migrations/003-work-audit.sql', import.meta.url), 'utf8')));
      if (this.schemaVersion() !== 3) throw new Error('UNSUPPORTED_SCHEMA');
    } catch (error) { this.close(); throw error; }
  }
  close() { if (!this.closed) { this.db.close(); this.closed = true; } }
  schemaVersion() { return Number(this.db.prepare('PRAGMA user_version').get()?.user_version); }
  journalMode() { return this.db.prepare('PRAGMA journal_mode').get()?.journal_mode; }
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (error) {
      try { if (this.db.isTransaction) this.db.exec('ROLLBACK'); }
      catch { try { this.close(); } catch { /* Preserve the primary failure; no further writes. */ } }
      throw error;
    }
  }
  createProject(id: string, data?: ProjectContext) {
    const time = now();
    this.db.prepare('INSERT INTO projects(id,profile_id,created_at,updated_at,payload) VALUES (?,?,?,?,?)').run(id, this.profileId, time, time, data ? JSON.stringify(data) : null);
  }
  createRevision(project: string, revision: string, data?: RequirementData) {
    const time = now();
    if (data) for (const id of new Set([...data.observationIds, ...data.sourceSpans.map(s => s.observationId)])) {
      if (!this.getObservation(id)) throw new Error('OBSERVATION_SCOPE');
    }
    this.db.prepare('INSERT INTO revisions(id,project_id,created_at,profile_id,updated_at,payload) VALUES (?,?,?,?,?,?)').run(revision, project, time, this.profileId, time, data ? JSON.stringify(data) : null);
  }
  ingestObservation(data: SourceObservation): RecordEnvelope<SourceObservation> {
    const identity = data.identity;
    const key = identity.kind === 'import' ? [identity.kind, identity.importId] : [identity.kind, identity.provider, identity.verifiedAccountId, identity.courseId, identity.surface, identity.nativeId];
    for (const id of data.parentIds) if (!this.getObservation(id)) throw new Error('OBSERVATION_SCOPE');
    const time = now();
    const payload = JSON.stringify(data), observationHash = createHash('sha256').update(payload).digest('hex');
    this.db.prepare('INSERT INTO observations(id,profile_id,identity_key,snapshot_hash,observation_hash,payload,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(profile_id,identity_key,snapshot_hash,observation_hash) DO NOTHING').run(randomUUID(), this.profileId, JSON.stringify(key), data.snapshot.sha256, observationHash, payload, time, time);
    const row = this.db.prepare('SELECT id FROM observations WHERE profile_id=? AND identity_key=? AND snapshot_hash=? AND observation_hash=?').get(this.profileId, JSON.stringify(key), data.snapshot.sha256, observationHash)!;
    return this.getObservation(String(row.id))!;
  }
  private envelope<T>(table: 'observations' | 'revisions' | 'projects', id: string): RecordEnvelope<T> | undefined {
    const row = this.db.prepare(`SELECT * FROM ${table} WHERE id=? AND profile_id=?`).get(id, this.profileId);
    if (!row) return undefined;
    return { id: String(row.id), profileId: String(row.profile_id), schemaVersion: Number(row.schema_version), createdAt: String(row.created_at), updatedAt: String(row.updated_at), data: row.payload === null ? null as T : JSON.parse(String(row.payload)) as T };
  }
  getObservation(id: string) { return this.envelope<SourceObservation>('observations', id); }
  getRevision(id: string) { return this.envelope<RequirementData | null>('revisions', id); }
  getProject(id: string) { return this.envelope<ProjectContext | null>('projects', id); }
  getCheckpoint(id: string) {
    const row = this.db.prepare('SELECT * FROM checkpoints WHERE id=? AND profile_id=?').get(id, this.profileId);
    if (!row) return undefined;
    return { id: String(row.id), profileId: this.profileId, schemaVersion: Number(row.schema_version), createdAt: String(row.created_at), updatedAt: String(row.updated_at), data: JSON.parse(String(row.payload)) as unknown,
      fence: { workId: String(row.work_id), attemptId: String(row.attempt_id), attemptSeq: row.attempt_seq === null ? null : Number(row.attempt_seq), requirementRevisionId: String(row.requirement_revision_id), ownershipEpoch: row.ownership_epoch === null ? null : Number(row.ownership_epoch) } };
  }
  enqueueWork(project: string, revision: string, action = 'prepare'): WorkRow {
    if (!this.db.prepare('SELECT id FROM revisions WHERE id=? AND project_id=?').get(revision, project)) throw new Error('REVISION_SCOPE');
    const time = now();
    this.db.prepare('INSERT INTO work_orders(id,project_id,requirement_revision_id,action,created_at,profile_id,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(project_id,requirement_revision_id,action) DO NOTHING').run(randomUUID(), project, revision, action, time, this.profileId, time);
    return this.db.prepare('SELECT * FROM work_orders WHERE project_id=? AND requirement_revision_id=? AND action=?').get(project, revision, action) as unknown as WorkRow;
  }
  getWork(id: string) { return this.db.prepare('SELECT * FROM work_orders WHERE id=? AND profile_id=?').get(id, this.profileId) as unknown as WorkRow | undefined; }
  beginAttempt(workId: string): AttemptFence {
    return this.transaction(() => {
      const work = this.getWork(workId);
      if (!work) throw new Error('NOT_FOUND');
      if (work.current_attempt_id || this.db.prepare('SELECT id FROM attempts WHERE profile_id=? AND project_id=? AND requirement_revision_id=? AND active=1').get(this.profileId, work.project_id, work.requirement_revision_id)) throw new Error('ACTIVE_ATTEMPT');
      if (!['READY_TO_PREPARE', 'RETRYING'].includes(work.state) || (work.retry_at !== null && work.retry_at > now())) throw new Error('INVALID_TRANSITION');
      const attemptId = randomUUID(), attemptSeq = work.attempt_seq + 1;
      const time = now();
      this.db.prepare('INSERT INTO attempts(id,work_id,seq,created_at,profile_id,project_id,requirement_revision_id,ownership_epoch,active,updated_at) VALUES (?,?,?,?,?,?,?,?,1,?)').run(attemptId, workId, attemptSeq, time, this.profileId, work.project_id, work.requirement_revision_id, work.ownership_epoch, time);
      this.db.prepare("UPDATE work_orders SET current_attempt_id=?, attempt_seq=?, state='PREPARING', reason=NULL, next_action=NULL, updated_at=?, record_version=record_version+1 WHERE id=? AND current_attempt_id IS NULL AND attempt_seq=?").run(attemptId, attemptSeq, time, workId, work.attempt_seq);
      this.audit(workId, work.state, 'PREPARING', 'ENGINE_CLAIM', attemptId);
      return { workId, attemptId, attemptSeq, requirementRevisionId: work.requirement_revision_id, ownershipEpoch: work.ownership_epoch };
    });
  }
  guard(f: AttemptFence) {
    const w = this.getWork(f.workId);
    if (!w || w.current_attempt_id !== f.attemptId || w.attempt_seq !== f.attemptSeq || w.requirement_revision_id !== f.requirementRevisionId || w.ownership_epoch !== f.ownershipEpoch || !['PREPARING', 'VERIFYING'].includes(w.state)) throw new Error('STALE_ATTEMPT');
  }
  private audit(workId: string, prior: string, next: string, reason: string, attemptId: string | null) {
    const w = this.getWork(workId)!;
    const checkpointId = this.db.prepare('SELECT id FROM checkpoints WHERE work_id=? ORDER BY rowid DESC LIMIT 1').get(workId)?.id ?? null;
    this.db.prepare('INSERT INTO events(id,work_id,attempt_id,payload,created_at,profile_id,requirement_revision_id,attempt_seq,ownership_epoch,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(randomUUID(), workId, attemptId, JSON.stringify({ actor: reason === 'USER_TAKEOVER' ? 'user' : 'engine', prior, next, reason, checkpointId }), now(), this.profileId, w.requirement_revision_id, w.attempt_seq, w.ownership_epoch, now());
  }
  fenceInterrupted(reason = 'PROCESS_RESTART') {
    this.transaction(() => {
      const rows = this.db.prepare('SELECT id FROM work_orders WHERE profile_id=? AND (current_attempt_id IS NOT NULL OR EXISTS(SELECT 1 FROM attempts WHERE work_id=work_orders.id AND active=1))').all(this.profileId);
      for (const row of rows) this.endAttempt(String(row.id), false, reason);
    });
  }
  private endAttempt(workId: string, takeover: boolean, interruptionReason = 'PROCESS_RESTART') {
    const w = this.getWork(workId);
    if (!w) throw new Error('NOT_FOUND');
    if (takeover && w.state === 'CANCELLED') throw new Error('INVALID_TRANSITION');
    const retry = ['PREPARING', 'VERIFYING'].includes(w.state);
    const next = takeover ? 'PAUSED' : retry ? 'RETRYING' : w.state, reason = takeover ? 'USER_TAKEOVER' : interruptionReason;
    const time = now();
    const sequence = Math.max(w.attempt_seq, Number(this.db.prepare('SELECT COALESCE(MAX(seq),0) AS seq FROM attempts WHERE work_id=?').get(workId)?.seq)) + 1;
    this.db.prepare('UPDATE attempts SET active=0,updated_at=? WHERE work_id=? AND active=1').run(time, workId);
    this.db.prepare('UPDATE work_orders SET ownership_epoch=ownership_epoch+?, attempt_seq=?, current_attempt_id=NULL, state=?, reason=?, next_action=?, resume_state=?, updated_at=?, record_version=record_version+1 WHERE id=?').run(takeover ? 1 : 0, sequence, next, reason, takeover ? 'WAIT_FOR_HAND_BACK' : retry ? 'REVALIDATE_AND_RETRY' : w.next_action, w.state === 'PAUSED' ? w.resume_state : w.state, time, workId);
    this.audit(workId, w.state, next, reason, w.current_attempt_id);
  }
  takeOver(workId: string) { this.transaction(() => this.endAttempt(workId, true)); }
  checkpoint(f: AttemptFence, payload: unknown) { return this.record('checkpoints', f, payload); }
  event(f: AttemptFence, payload: unknown) { return this.record('events', f, payload); }
  private record(table: 'events' | 'checkpoints', f: AttemptFence, payload: unknown) {
    return this.transaction(() => {
      this.guard(f); const id = randomUUID();
      const time = now();
      this.db.prepare(`INSERT INTO ${table}(id,work_id,attempt_id,payload,created_at,profile_id,requirement_revision_id,attempt_seq,ownership_epoch,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`).run(id, f.workId, f.attemptId, JSON.stringify(payload), time, this.profileId, f.requirementRevisionId, f.attemptSeq, f.ownershipEpoch, time);
      return id;
    });
  }
  stageCandidate(f: AttemptFence, bytes: Uint8Array) {
    this.guard(f);
    const id = randomUUID(), hash = createHash('sha256').update(bytes).digest('hex');
    const dir = this.directory('candidates');
    const file = join(dir, id); writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 });
    const fd = openSync(file, 'r+'); try { fsyncSync(fd); } finally { closeSync(fd); }
    this.transaction(() => { this.guard(f); const time = now(); this.db.prepare("INSERT INTO publication_journal(id,work_id,fence,sha256,phase,created_at,profile_id,updated_at) VALUES (?,?,?,?,'STAGED',?,?,?)").run(id, f.workId, JSON.stringify(f), hash, time, this.profileId, time); });
    return { id, sha256: hash, path: file };
  }
  publishCandidate(f: AttemptFence, bytes: Uint8Array): ArtifactRow {
    const staged = this.stageCandidate(f, bytes);
    const dir = this.directory('artifacts');
    const final = join(dir, staged.id);
    return this.transaction(() => {
      this.guard(f); renameWithRetry(staged.path, final);
      const time = now();
      this.db.prepare("INSERT INTO artifacts(id,work_id,sha256,path,readiness,created_at,profile_id,requirement_revision_id,ownership_epoch,version_id,content_type,updated_at,integrity_status) VALUES (?,?,?,?,'DRAFT_INCOMPLETE',?,?,?,?,?,'application/octet-stream',?,'VERIFIED')").run(staged.id, f.workId, staged.sha256, final, time, this.profileId, f.requirementRevisionId, f.ownershipEpoch, staged.id, time);
      this.db.prepare("UPDATE publication_journal SET phase='COMMITTED',updated_at=? WHERE id=?").run(time, staged.id);
      return { ...staged, path: final };
    });
  }
  artifacts(workId: string) { return this.db.prepare("SELECT * FROM artifacts WHERE work_id=? AND profile_id=? AND integrity_status='VERIFIED'").all(workId, this.profileId) as unknown as ArtifactRow[]; }
  private directory(name: 'artifacts' | 'candidates' | 'quarantine') {
    if (lstatSync(this.root).isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
    const dir = join(this.root, name);
    mkdirSync(dir, { recursive: true });
    const stat = lstatSync(dir);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
    return dir;
  }
  private finishRetention(id: string, source: string, retained: string) {
    if (!/^[a-f0-9-]{36}$/.test(id) || retained !== join(this.directory('quarantine'), id) || !['candidates', 'artifacts'].some(dir => dirname(source) === join(this.root, dir)) || basename(source) === '.' || basename(source) === '..') throw new Error('INVALID_RETENTION_PATH');
    if (existsSync(retained)) {
      if (!lstatSync(retained).isFile() || lstatSync(retained).isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
      if (existsSync(source)) throw new Error('RETENTION_CONFLICT');
    } else if (existsSync(source)) {
      const stat = lstatSync(source);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
      renameWithRetry(source, retained);
    }
    this.db.prepare('UPDATE retained_files SET phase=?,updated_at=? WHERE id=?').run(existsSync(retained) ? 'RETAINED' : 'MISSING', now(), id);
  }
  private quarantine(source: string, journalId: string | null = null) {
    const stat = lstatSync(source);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
    const id = randomUUID(), path = join(this.directory('quarantine'), id), time = now();
    this.db.prepare("INSERT INTO retained_files(id,journal_id,source_path,retained_path,phase,created_at,updated_at) VALUES (?,?,?,?,'PLANNED',?,?)").run(id, journalId, source, path, time, time);
    this.finishRetention(id, source, path);
    return path;
  }
  reconcile() {
    let quarantined = 0, orphans = 0, invalidArtifacts = 0;
    const candidates = this.directory('candidates'), artifacts = this.directory('artifacts');
    for (const row of this.db.prepare("SELECT * FROM retained_files WHERE phase='PLANNED'").all()) this.finishRetention(String(row.id), String(row.source_path), String(row.retained_path));
    for (const row of this.db.prepare("SELECT id FROM publication_journal WHERE phase='STAGED'").all()) {
      // Never adopt a possibly stale interrupted publication. Retain bytes for later review.
      const id = String(row.id);
      if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)) throw new Error('INVALID_JOURNAL_ID');
      let retained = this.db.prepare("SELECT retained_path FROM retained_files WHERE journal_id=? AND phase='RETAINED' ORDER BY rowid LIMIT 1").get(id)?.retained_path ?? null;
      for (const dir of ['candidates', 'artifacts']) {
        const source = join(this.root, dir, id);
        if (existsSync(source)) retained = this.quarantine(source, id);
      }
      this.db.prepare("UPDATE publication_journal SET phase='QUARANTINED',quarantine_path=?,updated_at=? WHERE id=?").run(retained, now(), id); quarantined++;
    }
    const knownArtifacts = new Set<string>();
    for (const row of this.db.prepare('SELECT id,path,sha256 FROM artifacts').all()) {
      const id = String(row.id), expected = join(artifacts, id);
      if (String(row.path) !== expected || !/^[a-f0-9-]{36}$/.test(id)) throw new Error('INVALID_ARTIFACT_PATH');
      knownArtifacts.add(id);
      let status = 'MISSING';
      if (existsSync(expected)) {
        if (!lstatSync(expected).isFile() || lstatSync(expected).isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
        status = createHash('sha256').update(readFileSync(expected)).digest('hex') === row.sha256 ? 'VERIFIED' : 'HASH_MISMATCH';
      }
      if (status !== 'VERIFIED') invalidArtifacts++;
      this.db.prepare('UPDATE artifacts SET integrity_status=?,updated_at=? WHERE id=?').run(status, now(), id);
    }
    for (const dir of [candidates, artifacts]) for (const name of readdirSync(dir)) {
      if (dir === artifacts && knownArtifacts.has(name)) continue;
      this.quarantine(join(dir, name)); orphans++;
    }
    // Inventory bytes retained by pre-index versions without inventing origin
    // or readiness. Never age out drafts as a side effect of engine startup.
    const quarantine = this.directory('quarantine');
    const indexed = new Set(this.db.prepare('SELECT retained_path FROM retained_files').all().map(row => String(row.retained_path)));
    for (const name of readdirSync(quarantine)) {
      const path = join(quarantine, name);
      if (indexed.has(path)) continue;
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
      const journal = this.db.prepare('SELECT id FROM publication_journal WHERE quarantine_path=?').get(path)?.id ?? null;
      this.db.prepare("INSERT INTO retained_files(id,journal_id,source_path,retained_path,phase,created_at,updated_at) VALUES (?,?,NULL,?,'RETAINED',?,?)").run(randomUUID(), journal, path, now(), now());
    }
    return { quarantined, orphans, invalidArtifacts };
  }
}
