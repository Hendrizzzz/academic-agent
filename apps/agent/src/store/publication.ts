import { createHash, randomUUID } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  openSync,
  fsyncSync,
  closeSync,
  existsSync,
  lstatSync,
  readdirSync,
} from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { renameWithRetry } from './files.ts';
import type { AttemptFence } from '../../../../packages/contracts/src/index.ts';
import type { ArtifactRow } from './types.ts';
import type { Store } from './database.ts';
import { SQL } from './sql.ts';
import { utcNow } from './types.ts';


// Structural view of the verifier's report. The store never imports the artifacts layer
// (it is staged as a self-contained engine module); trust is established by the verifier
// registering each report it issues in a process-wide registry that only it writes.
export interface PublishableReport {
  readonly requirementRevisionId: string;
  readonly candidateHash: string;
  readonly readiness: 'PREPARED_PRIVATE' | 'DRAFT_INCOMPLETE';
  readonly mandatory: string;
  readonly unresolved: readonly string[];
}
export const ISSUED_REPORTS = Symbol.for('academic-agent.issued-verification-reports');
function isIssuedReport(report: unknown): report is PublishableReport {
  const registry = (globalThis as Record<symbol, unknown>)[ISSUED_REPORTS] as WeakSet<object> | undefined;
  return typeof report === 'object' && report !== null && registry?.has(report) === true;
}

export type PublishConflictCode =
  | 'STALE_ATTEMPT'
  | 'OWNERSHIP_MISMATCH'
  | 'REQUIREMENT_REVISION_MISMATCH'
  | 'NOT_VERIFYING'
  | 'HASH_MISMATCH'
  | 'REPORT_NOT_TRUSTED'
  | 'PRIOR_ARTIFACT_MISMATCH'
  // The student saved their own changes to the version being revised after the revision started.
  | 'HUMAN_EDIT_DURING_RUN';

// Typed identity/ownership/journal mismatch. The candidate is retained by the caller.
export interface PublishConflict {
  readonly status: 'CONFLICT';
  readonly code: PublishConflictCode;
}

export interface ArtifactRef {
  readonly status: 'PUBLISHED';
  readonly artifactId: string;
  readonly versionId: string;
  readonly sha256: string;
  readonly requirementRevisionId: string;
  readonly readiness: 'PREPARED_PRIVATE' | 'DRAFT_INCOMPLETE';
  readonly reportSha256: string;
  readonly path: string;
}

export interface PublishVerifiedRequest {
  readonly fence: AttemptFence;
  readonly bytes: Uint8Array;
  readonly report: PublishableReport;
  readonly brief: string;
  readonly contentType: string;
  readonly expectedRequirementRevisionId: string;
  readonly priorArtifactId?: string;
  // The student's file as it was when this attempt read it; publishing stops if it changed since.
  readonly humanBaseline?: { readonly path: string; readonly sha256: string };
}

function fileHash(path: string): string | null {
  try {
    return createHash('sha256').update(readFileSync(path)).digest('hex');
  } catch {
    return null; // missing or locked by the editor: treat as changed
  }
}

class ConflictSignal extends Error {
  code: PublishConflictCode;
  constructor(code: PublishConflictCode) {
    super(code);
    this.code = code;
  }
}

export class ArtifactPublication {
  private store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  stageCandidate(fence: AttemptFence, bytes: Uint8Array) {
    this.store.guard(fence);
    const id = randomUUID(),
      contentHash = createHash('sha256').update(bytes).digest('hex');
    const directoryPath = this.directory('candidates');
    const candidatePath = join(directoryPath, id);
    writeFileSync(candidatePath, bytes, { flag: 'wx', mode: 0o600 });
    const fileDescriptor = openSync(candidatePath, 'r+');
    try {
      fsyncSync(fileDescriptor);
    } finally {
      closeSync(fileDescriptor);
    }
    this.store.transaction(() => {
      this.store.guard(fence);
      const time = utcNow();
      this.store.db
        .prepare(SQL.insertStagedPublication)
        .run(
          id,
          fence.workId,
          JSON.stringify(fence),
          contentHash,
          time,
          this.store.profileId,
          time,
        );
    });
    return { id, sha256: contentHash, path: candidatePath };
  }

  publishCandidate(fence: AttemptFence, bytes: Uint8Array): ArtifactRow {
    const staged = this.store.stageCandidate(fence, bytes);
    const directoryPath = this.directory('artifacts');
    const artifactPath = join(directoryPath, staged.id);
    return this.store.transaction(() => {
      this.store.guard(fence);
      renameWithRetry(staged.path, artifactPath);
      const time = utcNow();
      this.store.db
        .prepare(SQL.insertArtifact)
        .run(
          staged.id,
          fence.workId,
          staged.sha256,
          artifactPath,
          time,
          this.store.profileId,
          fence.requirementRevisionId,
          fence.ownershipEpoch,
          staged.id,
          time,
        );
      this.store.db.prepare(SQL.commitPublication).run(time, staged.id);
      return { ...staged, path: artifactPath };
    });
  }

  // Identity checks, in order of specificity. Returns the first mismatch, never throws.
  private conflict(request: PublishVerifiedRequest, hash: string): PublishConflictCode | undefined {
    const { fence } = request;
    const work = this.store.getWork(fence.workId);
    if (!work) return 'STALE_ATTEMPT';
    if (work.ownership_epoch !== fence.ownershipEpoch) return 'OWNERSHIP_MISMATCH';
    if (
      work.requirement_revision_id !== fence.requirementRevisionId ||
      request.expectedRequirementRevisionId !== work.requirement_revision_id ||
      request.report?.requirementRevisionId !== work.requirement_revision_id
    )
      return 'REQUIREMENT_REVISION_MISMATCH';
    if (work.current_attempt_id !== fence.attemptId || work.attempt_seq !== fence.attemptSeq)
      return 'STALE_ATTEMPT';
    if (work.state !== 'VERIFYING') return work.state === 'PREPARING' ? 'NOT_VERIFYING' : 'STALE_ATTEMPT';
    if (!isIssuedReport(request.report)) return 'REPORT_NOT_TRUSTED';
    const report = request.report;
    const ready = report.mandatory === 'PASS' && report.unresolved.length === 0;
    if ((report.readiness === 'PREPARED_PRIVATE') !== ready) return 'REPORT_NOT_TRUSTED';
    if (report.candidateHash !== hash) return 'HASH_MISMATCH';
    const latest = this.store.db
      .prepare(SQL.selectLatestVerifiedArtifact)
      .get(fence.workId, this.store.profileId) as { id?: string } | undefined;
    if ((request.priorArtifactId ?? null) !== (latest?.id ?? null)) return 'PRIOR_ARTIFACT_MISMATCH';
    if (request.humanBaseline && fileHash(request.humanBaseline.path) !== request.humanBaseline.sha256) return 'HUMAN_EDIT_DURING_RUN';
    return undefined;
  }

  // Staging -> durable journal -> same-volume rename -> database commit, then the work
  // transition, all behind the attempt CAS. Quality failure publishes DRAFT_INCOMPLETE; only
  // identity/ownership/journal mismatches are conflicts, and those retain the candidate.
  publishVerified(request: PublishVerifiedRequest): ArtifactRef | PublishConflict {
    const hash = createHash('sha256').update(request.bytes).digest('hex');
    const early = this.conflict(request, hash);
    if (early) return { status: 'CONFLICT', code: early };
    let staged: { id: string; sha256: string; path: string };
    try {
      staged = this.store.stageCandidate(request.fence, request.bytes);
    } catch (error) {
      if ((error as Error).message === 'STALE_ATTEMPT') return { status: 'CONFLICT', code: 'STALE_ATTEMPT' };
      throw error;
    }
    const directoryPath = this.directory('artifacts');
    const artifactPath = join(directoryPath, staged.id);
    const body = JSON.stringify(request.report);
    const reportSha = createHash('sha256').update(body).digest('hex');
    const readiness = request.report.readiness;
    try {
      return this.store.transaction(() => {
        const again = this.conflict(request, hash);
        if (again) throw new ConflictSignal(again);
        renameWithRetry(staged.path, artifactPath);
        const time = utcNow();
        this.store.db
          .prepare(SQL.insertVerifiedArtifact)
          .run(
            staged.id,
            request.fence.workId,
            staged.sha256,
            artifactPath,
            readiness,
            time,
            this.store.profileId,
            request.fence.requirementRevisionId,
            request.fence.ownershipEpoch,
            staged.id,
            request.priorArtifactId ?? null,
            request.contentType,
            time,
          );
        this.store.db
          .prepare(SQL.insertVerificationReport)
          .run(
            randomUUID(),
            staged.id,
            request.fence.workId,
            this.store.profileId,
            request.fence.requirementRevisionId,
            readiness,
            reportSha,
            body,
            request.brief,
            time,
          );
        this.store.db.prepare(SQL.commitPublication).run(time, staged.id);
        this.store.completeVerification(
          request.fence,
          readiness,
          readiness === 'PREPARED_PRIVATE'
            ? 'REVIEW_OR_SUBMIT_PER_POLICY'
            : 'RESOLVE_UNRESOLVED_MANDATORY_ITEMS',
        );
        return {
          status: 'PUBLISHED' as const,
          artifactId: staged.id,
          versionId: staged.id,
          sha256: staged.sha256,
          requirementRevisionId: request.fence.requirementRevisionId,
          readiness,
          reportSha256: reportSha,
          path: artifactPath,
        };
      });
    } catch (error) {
      if (error instanceof ConflictSignal) return { status: 'CONFLICT', code: error.code };
      throw error;
    }
  }

  // The immutable report for a published version; the stored body is re-hashed on read.
  report(artifactId: string) {
    const row = this.store.db
      .prepare(SQL.selectVerificationReport)
      .get(artifactId, this.store.profileId) as
      | { body: string; sha256: string; readiness: string; brief: string }
      | undefined;
    if (!row) return undefined;
    if (createHash('sha256').update(row.body).digest('hex') !== row.sha256)
      throw new Error('REPORT_HASH_MISMATCH');
    return { body: JSON.parse(row.body) as unknown, sha256: row.sha256, readiness: row.readiness, brief: row.brief };
  }

  latestArtifact(workId: string) {
    return this.store.db
      .prepare(SQL.selectLatestVerifiedArtifact)
      .get(workId, this.store.profileId) as unknown as
      | (ArtifactRow & { readiness: string; requirement_revision_id: string; parent_artifact_id: string | null })
      | undefined;
  }

  artifacts(workId: string) {
    return this.store.db
      .prepare(SQL.selectVerifiedArtifacts)
      .all(workId, this.store.profileId) as unknown as ArtifactRow[];
  }

  private directory(name: 'artifacts' | 'candidates' | 'quarantine') {
    if (lstatSync(this.store.root).isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
    const directoryPath = join(this.store.root, name);
    mkdirSync(directoryPath, { recursive: true });
    const stat = lstatSync(directoryPath);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
    return directoryPath;
  }

  private finishRetention(id: string, source: string, retained: string) {
    if (
      !/^[a-f0-9-]{36}$/.test(id) ||
      retained !== join(this.directory('quarantine'), id) ||
      !['candidates', 'artifacts'].some(
        (directoryPath) => dirname(source) === join(this.store.root, directoryPath),
      ) ||
      basename(source) === '.' ||
      basename(source) === '..'
    )
      throw new Error('INVALID_RETENTION_PATH');
    if (existsSync(retained)) {
      if (!lstatSync(retained).isFile() || lstatSync(retained).isSymbolicLink())
        throw new Error('PROFILE_REPARSE_POINT');
      if (existsSync(source)) throw new Error('RETENTION_CONFLICT');
    } else if (existsSync(source)) {
      const stat = lstatSync(source);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
      renameWithRetry(source, retained);
    }
    this.store.db
      .prepare(SQL.updateRetentionPhase)
      .run(existsSync(retained) ? 'RETAINED' : 'MISSING', utcNow(), id);
  }

  private quarantine(source: string, journalId: string | null = null) {
    const stat = lstatSync(source);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
    const id = randomUUID(),
      path = join(this.directory('quarantine'), id),
      time = utcNow();
    this.store.db.prepare(SQL.insertRetentionPlan).run(id, journalId, source, path, time, time);
    this.finishRetention(id, source, path);
    return path;
  }

  reconcile() {
    let quarantined = 0,
      orphans = 0,
      invalidArtifacts = 0;
    const candidates = this.directory('candidates'),
      artifacts = this.directory('artifacts');
    for (const row of this.store.db.prepare(SQL.selectRetentionPlans).all())
      this.finishRetention(String(row.id), String(row.source_path), String(row.retained_path));
    for (const row of this.store.db.prepare(SQL.selectStagedPublications).all()) {
      // Never adopt a possibly stale interrupted publication. Retain bytes for later review.
      const id = String(row.id);
      if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id))
        throw new Error('INVALID_JOURNAL_ID');
      let retained =
        this.store.db.prepare(SQL.selectRetainedPublication).get(id)?.retained_path ?? null;
      for (const directoryPath of ['candidates', 'artifacts']) {
        const source = join(this.store.root, directoryPath, id);
        if (existsSync(source)) retained = this.quarantine(source, id);
      }
      this.store.db.prepare(SQL.quarantinePublication).run(retained, utcNow(), id);
      quarantined++;
    }
    const knownArtifacts = new Set<string>();
    for (const row of this.store.db.prepare(SQL.selectArtifactIntegrity).all()) {
      const id = String(row.id),
        expectedPath = join(artifacts, id);
      if (String(row.path) !== expectedPath || !/^[a-f0-9-]{36}$/.test(id))
        throw new Error('INVALID_ARTIFACT_PATH');
      knownArtifacts.add(id);
      let status = 'MISSING';
      if (existsSync(expectedPath)) {
        if (!lstatSync(expectedPath).isFile() || lstatSync(expectedPath).isSymbolicLink())
          throw new Error('PROFILE_REPARSE_POINT');
        status =
          createHash('sha256').update(readFileSync(expectedPath)).digest('hex') === row.sha256
            ? 'VERIFIED'
            : 'HASH_MISMATCH';
      }
      if (status !== 'VERIFIED') invalidArtifacts++;
      this.store.db.prepare(SQL.updateArtifactIntegrity).run(status, utcNow(), id);
    }
    for (const directoryPath of [candidates, artifacts])
      for (const name of readdirSync(directoryPath)) {
        if (directoryPath === artifacts && knownArtifacts.has(name)) continue;
        this.quarantine(join(directoryPath, name));
        orphans++;
      }
    // Inventory bytes retained by pre-index versions without inventing origin
    // or readiness. Never age out drafts as a side effect of engine startup.
    const quarantine = this.directory('quarantine');
    const indexedPaths = new Set(
      this.store.db
        .prepare(SQL.selectRetainedPaths)
        .all()
        .map((row) => String(row.retained_path)),
    );
    for (const name of readdirSync(quarantine)) {
      const path = join(quarantine, name);
      if (indexedPaths.has(path)) continue;
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
      const journalId = this.store.db.prepare(SQL.selectQuarantineJournal).get(path)?.id ?? null;
      this.store.db
        .prepare(SQL.insertLegacyRetention)
        .run(randomUUID(), journalId, path, utcNow(), utcNow());
    }
    return { quarantined, orphans, invalidArtifacts };
  }
}
