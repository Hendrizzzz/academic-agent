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
