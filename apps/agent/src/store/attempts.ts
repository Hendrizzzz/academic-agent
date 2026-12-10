import { randomUUID } from 'node:crypto';
import type { AttemptFence } from '../../../../packages/contracts/src/index.ts';
import type { WorkRow } from './types.ts';
import type { Store } from './database.ts';
import { SQL } from './sql.ts';
import { utcNow } from './types.ts';

export class WorkAttempts {
  private store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  enqueueWork(projectId: string, revisionId: string, action = 'prepare'): WorkRow {
    if (!this.store.db.prepare(SQL.selectProjectRevision).get(revisionId, projectId))
      throw new Error('REVISION_SCOPE');
    const time = utcNow();
    this.store.db
      .prepare(SQL.insertWork)
      .run(randomUUID(), projectId, revisionId, action, time, this.store.profileId, time);
    return this.store.db
      .prepare(SQL.selectEnqueuedWork)
      .get(projectId, revisionId, action) as unknown as WorkRow;
  }

  getWork(id: string) {
    return this.store.db.prepare(SQL.selectWork).get(id, this.store.profileId) as unknown as
      | WorkRow
      | undefined;
  }

  beginAttempt(workId: string): AttemptFence {
    return this.store.transaction(() => {
      const work = this.store.getWork(workId);
      if (!work) throw new Error('NOT_FOUND');
      if (
        work.current_attempt_id ||
        this.store.db
          .prepare(SQL.selectActiveAttempt)
          .get(this.store.profileId, work.project_id, work.requirement_revision_id)
      )
        throw new Error('ACTIVE_ATTEMPT');
      if (
        !['READY_TO_PREPARE', 'RETRYING', 'WAITING_MODEL'].includes(work.state) ||
        (work.retry_at !== null && work.retry_at > utcNow())
      )
        throw new Error('INVALID_TRANSITION');
      const attemptId = randomUUID(),
        attemptSeq = work.attempt_seq + 1;
      const time = utcNow();
      this.store.db
        .prepare(SQL.insertAttempt)
        .run(
          attemptId,
          workId,
          attemptSeq,
          time,
          this.store.profileId,
          work.project_id,
          work.requirement_revision_id,
          work.ownership_epoch,
          time,
        );
      this.store.db
        .prepare(SQL.claimWork)
        .run(attemptId, attemptSeq, time, workId, work.attempt_seq);
      this.audit(workId, work.state, 'PREPARING', 'ENGINE_CLAIM', attemptId);
      return {
        workId,
        attemptId,
        attemptSeq,
        requirementRevisionId: work.requirement_revision_id,
        ownershipEpoch: work.ownership_epoch,
      };
    });
  }

  // Releases the current attempt under its CAS into a runnable/parked state, keeping every
  // checkpoint. WAITING_MODEL = a specific missing capability; RETRYING = an engine-classified
  // error (the next claim resumes the next safe step with a new attempt fence).
  release(fence: AttemptFence, state: 'WAITING_MODEL' | 'RETRYING', reason: string, nextAction: string) {
    this.store.transaction(() => {
      this.store.guard(fence);
      const prior = this.store.getWork(fence.workId)!.state;
      const time = utcNow();
      const result = this.store.db
        .prepare(SQL.parkWork)
        .run(state, reason, nextAction, time, fence.workId, fence.attemptId, fence.attemptSeq, fence.ownershipEpoch);
      if (Number(result.changes) !== 1) throw new Error('STALE_ATTEMPT');
      this.store.db.prepare(SQL.deactivateAttempts).run(time, fence.workId);
      this.audit(fence.workId, prior, state, reason, fence.attemptId);
    });
  }

  // Queued work that cannot start (no AI enabled, none available): record why, without claiming an
  // attempt. Only for runnable work nobody holds; a repeat of the same reason changes nothing.
  wait(workId: string, reason: string, nextAction: string, state: 'WAITING_MODEL' | 'NEEDS_YOU' = 'WAITING_MODEL') {
    this.store.transaction(() => {
      const work = this.store.getWork(workId);
      if (!work) throw new Error('NOT_FOUND');
      if (work.current_attempt_id || !['READY_TO_PREPARE', 'WAITING_MODEL', 'RETRYING', 'NEEDS_YOU'].includes(work.state))
        throw new Error('INVALID_TRANSITION');
      if (work.state === state && work.reason === reason && work.next_action === nextAction) return;
      const result = this.store.db
        .prepare(
          "UPDATE work_orders SET state=?, reason=?, next_action=?, updated_at=?, record_version=record_version+1 WHERE id=? AND current_attempt_id IS NULL AND state IN ('READY_TO_PREPARE','WAITING_MODEL','RETRYING','NEEDS_YOU')",
        )
        .run(state, reason, nextAction, utcNow(), workId);
      if (Number(result.changes) !== 1) throw new Error('INVALID_TRANSITION');
      this.audit(workId, work.state, state, reason, null);
    });
  }

  // The requirements changed (a teacher edit, a new version of the sheet): this order and its files are
  // kept for history but no longer current. Only for work nobody holds; take it over first if running.
  markStale(workId: string, reason: string) {
    this.store.transaction(() => {
      const work = this.store.getWork(workId);
      if (!work) throw new Error('NOT_FOUND');
      if (work.current_attempt_id || ['CANCELLED', 'STALE'].includes(work.state)) throw new Error('INVALID_TRANSITION');
      this.store.db
        .prepare("UPDATE work_orders SET state='STALE', reason=?, next_action='SEE_NEWER_VERSION', updated_at=?, record_version=record_version+1 WHERE id=? AND current_attempt_id IS NULL")
        .run(reason, utcNow(), workId);
      this.audit(workId, work.state, 'STALE', reason, null);
    });
  }

  park(fence: AttemptFence, reason: string, nextAction: string) {
    this.release(fence, 'WAITING_MODEL', reason, nextAction);
  }

  // PREPARING -> VERIFYING under the current attempt CAS (the runner has a validated candidate).
  beginVerification(fence: AttemptFence) {
    this.store.transaction(() => {
      this.store.guard(fence);
      const result = this.store.db
        .prepare(SQL.beginVerification)
        .run(utcNow(), fence.workId, fence.attemptId, fence.attemptSeq, fence.ownershipEpoch);
      if (Number(result.changes) !== 1) throw new Error('INVALID_TRANSITION');
      this.audit(fence.workId, 'PREPARING', 'VERIFYING', 'CANDIDATE_READY', fence.attemptId);
    });
  }

  // VERIFYING -> PREPARED_PRIVATE | DRAFT_INCOMPLETE. The caller holds the publication
  // transaction, so the artifact, report, journal commit and this transition are atomic.
  completeVerification(
    fence: AttemptFence,
    nextState: 'PREPARED_PRIVATE' | 'DRAFT_INCOMPLETE',
    nextAction: string,
  ) {
    const time = utcNow();
    const result = this.store.db
      .prepare(SQL.completeVerification)
      .run(
        nextState,
        nextState === 'PREPARED_PRIVATE' ? 'READINESS_POLICY_PASSED' : 'READINESS_POLICY_UNRESOLVED',
        nextAction,
        time,
        fence.workId,
        fence.attemptId,
        fence.attemptSeq,
        fence.ownershipEpoch,
      );
    if (Number(result.changes) !== 1) throw new Error('STALE_ATTEMPT');
    this.store.db.prepare(SQL.deactivateAttempts).run(time, fence.workId);
    this.audit(fence.workId, 'VERIFYING', nextState, 'READINESS_POLICY_APPLIED', fence.attemptId);
  }

  guard(fence: AttemptFence) {
    const work = this.store.getWork(fence.workId);
    if (
      !work ||
      work.current_attempt_id !== fence.attemptId ||
      work.attempt_seq !== fence.attemptSeq ||
      work.requirement_revision_id !== fence.requirementRevisionId ||
      work.ownership_epoch !== fence.ownershipEpoch ||
      !['PREPARING', 'VERIFYING'].includes(work.state)
    )
      throw new Error('STALE_ATTEMPT');
  }

  private audit(
    workId: string,
    prior: string,
    nextState: string,
    reason: string,
    attemptId: string | null,
  ) {
    const work = this.store.getWork(workId)!;
    const checkpointId = this.store.db.prepare(SQL.selectLatestCheckpoint).get(workId)?.id ?? null;
    this.store.db.prepare(SQL.insertAuditEvent).run(
      randomUUID(),
      workId,
      attemptId,
      JSON.stringify({
        actor: reason === 'USER_TAKEOVER' ? 'user' : 'engine',
        prior,
        next: nextState,
        reason,
        checkpointId,
      }),
      utcNow(),
      this.store.profileId,
      work.requirement_revision_id,
      work.attempt_seq,
      work.ownership_epoch,
      utcNow(),
    );
  }

  fenceInterrupted(reason = 'PROCESS_RESTART') {
    this.store.transaction(() => {
      const rows = this.store.db.prepare(SQL.selectInterruptedWork).all(this.store.profileId);
      for (const row of rows) this.endAttempt(String(row.id), false, reason);
    });
  }

  private endAttempt(
    workId: string,
    takeover: boolean,
    interruptionReason = 'PROCESS_RESTART',
    terminal?: 'CANCELLED',
  ) {
    const work = this.store.getWork(workId);
    if (!work) throw new Error('NOT_FOUND');
    if (takeover && work.state === 'CANCELLED') throw new Error('INVALID_TRANSITION');
    if (terminal && work.state === 'PREPARED_PRIVATE') throw new Error('INVALID_TRANSITION');
    const shouldRetry = ['PREPARING', 'VERIFYING'].includes(work.state);
    const nextState = terminal ?? (takeover ? 'PAUSED' : shouldRetry ? 'RETRYING' : work.state),
      reason = terminal ? 'USER_CANCEL' : takeover ? 'USER_TAKEOVER' : interruptionReason;
    const time = utcNow();
    const sequence =
      Math.max(
        work.attempt_seq,
        Number(this.store.db.prepare(SQL.selectMaxAttemptSequence).get(workId)?.seq),
      ) + 1;
    this.store.db.prepare(SQL.deactivateAttempts).run(time, workId);
    this.store.db
      .prepare(SQL.endAttempt)
      .run(
        takeover || terminal ? 1 : 0,
        sequence,
        nextState,
        reason,
        terminal ? null : takeover ? 'WAIT_FOR_HAND_BACK' : shouldRetry ? 'REVALIDATE_AND_RETRY' : work.next_action,
        work.state === 'PAUSED' ? work.resume_state : work.state,
        time,
        workId,
      );
    this.audit(workId, work.state, nextState, reason, work.current_attempt_id);
  }

  takeOver(workId: string) {
    this.store.transaction(() => this.endAttempt(workId, true));
  }

  // User controls (M1-06). pause = takeover fencing; resume only makes the work runnable (a new
  // attempt still needs the route/packet gates); abort fences and retains every record.
  pause(workId: string) {
    this.store.transaction(() => {
      if (this.store.getWork(workId)?.state === 'PAUSED') throw new Error('INVALID_TRANSITION');
      this.endAttempt(workId, true);
    });
  }

  resume(workId: string) {
    this.store.transaction(() => {
      const result = this.store.db.prepare(SQL.resumePaused).run(utcNow(), workId);
      if (Number(result.changes) !== 1) throw new Error('INVALID_TRANSITION');
      this.audit(workId, 'PAUSED', 'RETRYING', 'USER_RESUME', null);
    });
  }

  abort(workId: string) {
    this.store.transaction(() => this.endAttempt(workId, true, 'USER_CANCEL', 'CANCELLED'));
  }

  // A revision request is a new sibling order on the current requirement revision.
  requestRevision(sourceWorkId: string, notes: unknown) {
    if (typeof notes !== 'string' || notes.trim().length < 1 || notes.length > 5000)
      throw new Error('INVALID_REQUEST');
    return this.store.transaction(() => {
      const source = this.store.getWork(sourceWorkId);
      if (!source) throw new Error('NOT_FOUND');
      const created = this.enqueueWork(
        source.project_id,
        source.requirement_revision_id,
        `revise-${randomUUID().slice(0, 8)}`,
      );
      const parent = this.store.latestArtifact(sourceWorkId);
      this.store.db
        .prepare(SQL.insertRevisionRequest)
        .run(randomUUID(), created.id, sourceWorkId, parent?.id ?? null, notes, this.store.profileId, utcNow());
      return created;
    });
  }

  revisionNotes(workId: string) {
    return this.store.db.prepare(SQL.selectRevisionRequest).get(workId, this.store.profileId) as unknown as
      | { notes: string; source_work_id: string; parent_artifact_id: string | null; created_at: string }
      | undefined;
  }

  todayRows() {
    return this.store.db.prepare(SQL.selectTodayRows).all(this.store.profileId) as unknown as (WorkRow & {
      artifact_id: string | null;
      readiness: string | null;
      artifact_sha256: string | null;
    })[];
  }

  checkpoint(fence: AttemptFence, payload: unknown) {
    return this.record('checkpoints', fence, payload);
  }

  event(fence: AttemptFence, payload: unknown) {
    return this.record('events', fence, payload);
  }

  private record(table: 'events' | 'checkpoints', fence: AttemptFence, payload: unknown) {
    return this.store.transaction(() => {
      this.store.guard(fence);
      const id = randomUUID();
      const time = utcNow();
      this.store.db
        .prepare(SQL.insertFencedRecord(table))
        .run(
          id,
          fence.workId,
          fence.attemptId,
          JSON.stringify(payload),
          time,
          this.store.profileId,
          fence.requirementRevisionId,
          fence.attemptSeq,
          fence.ownershipEpoch,
          time,
        );
      return id;
    });
  }
}
