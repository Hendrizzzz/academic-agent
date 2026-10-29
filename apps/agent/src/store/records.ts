import { createHash, randomUUID } from 'node:crypto';
import type {
  SourceObservation,
  ProjectContext,
  RequirementData,
  RecordEnvelope,
} from '../../../../packages/contracts/src/index.ts';
import type { Store } from './database.ts';
import { SQL } from './sql.ts';
import { utcNow } from './types.ts';

export class SourceRecords {
  private store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  createProject(id: string, data?: ProjectContext) {
    const time = utcNow();
    this.store.db
      .prepare(SQL.insertProject)
      .run(id, this.store.profileId, time, time, data ? JSON.stringify(data) : null);
  }

  createRevision(projectId: string, revisionId: string, data?: RequirementData) {
    const time = utcNow();
    if (data)
      for (const id of new Set([
        ...data.observationIds,
        ...data.sourceSpans.map((span) => span.observationId),
      ])) {
        if (!this.store.getObservation(id)) throw new Error('OBSERVATION_SCOPE');
      }
    this.store.db
      .prepare(SQL.insertRevision)
      .run(
        revisionId,
        projectId,
        time,
        this.store.profileId,
        time,
        data ? JSON.stringify(data) : null,
      );
  }

  ingestObservation(data: SourceObservation): RecordEnvelope<SourceObservation> {
    const identity = data.identity;
    const identityKey =
      identity.kind === 'import'
        ? [identity.kind, identity.importId]
        : [
            identity.kind,
            identity.provider,
            identity.verifiedAccountId,
            identity.courseId,
            identity.surface,
            identity.nativeId,
          ];
    for (const id of data.parentIds)
      if (!this.store.getObservation(id)) throw new Error('OBSERVATION_SCOPE');
    const time = utcNow();
    const payload = JSON.stringify(data),
      observationHash = createHash('sha256').update(payload).digest('hex');
    this.store.db
      .prepare(SQL.insertObservation)
      .run(
        randomUUID(),
        this.store.profileId,
        JSON.stringify(identityKey),
        data.snapshot.sha256,
        observationHash,
        payload,
        time,
        time,
      );
    const row = this.store.db
      .prepare(SQL.selectObservationIdentity)
      .get(
        this.store.profileId,
        JSON.stringify(identityKey),
        data.snapshot.sha256,
        observationHash,
      )!;
    return this.store.getObservation(String(row.id))!;
  }

  private envelope<T>(
    table: 'observations' | 'revisions' | 'projects',
    id: string,
  ): RecordEnvelope<T> | undefined {
    const row = this.store.db.prepare(SQL.selectEnvelope(table)).get(id, this.store.profileId);
    if (!row) return undefined;
    return {
      id: String(row.id),
      profileId: String(row.profile_id),
      schemaVersion: Number(row.schema_version),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      data: row.payload === null ? (null as T) : (JSON.parse(String(row.payload)) as T),
    };
  }

  getObservation(id: string) {
    return this.envelope<SourceObservation>('observations', id);
  }

  getRevision(id: string) {
    return this.envelope<RequirementData | null>('revisions', id);
  }

  getProject(id: string) {
    return this.envelope<ProjectContext | null>('projects', id);
  }

  getCheckpoint(id: string) {
    const row = this.store.db.prepare(SQL.selectCheckpoint).get(id, this.store.profileId);
    if (!row) return undefined;
    return {
      id: String(row.id),
      profileId: this.store.profileId,
      schemaVersion: Number(row.schema_version),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      data: JSON.parse(String(row.payload)) as unknown,
      fence: {
        workId: String(row.work_id),
        attemptId: String(row.attempt_id),
        attemptSeq: row.attempt_seq === null ? null : Number(row.attempt_seq),
        requirementRevisionId: String(row.requirement_revision_id),
        ownershipEpoch: row.ownership_epoch === null ? null : Number(row.ownership_epoch),
      },
    };
  }
}
