import type {
  AttemptFence,
  SourceObservation,
  ProjectContext,
  RequirementData,
} from '../../../../packages/contracts/src/index.ts';
import { StoreConnection } from './connection.ts';
import { SourceRecords } from './records.ts';
import { WorkAttempts } from './attempts.ts';
import { ArtifactPublication } from './publication.ts';
import type { PublishVerifiedRequest } from './publication.ts';

// Public storage API; each collaborator owns one part of the persistence lifecycle.
export class Store extends StoreConnection {
  private records = new SourceRecords(this);
  private attempts = new WorkAttempts(this);
  private publication = new ArtifactPublication(this);

  createProject(id: string, data?: ProjectContext) {
    return this.records.createProject(id, data);
  }

  createRevision(projectId: string, revisionId: string, data?: RequirementData) {
    return this.records.createRevision(projectId, revisionId, data);
  }

  ingestObservation(data: SourceObservation) {
    return this.records.ingestObservation(data);
  }

  getObservation(id: string) {
    return this.records.getObservation(id);
  }

  getRevision(id: string) {
    return this.records.getRevision(id);
  }

  getProject(id: string) {
    return this.records.getProject(id);
  }

  getCheckpoint(id: string) {
    return this.records.getCheckpoint(id);
  }

  enqueueWork(projectId: string, revisionId: string, action = 'prepare') {
    return this.attempts.enqueueWork(projectId, revisionId, action);
  }

  getWork(id: string) {
    return this.attempts.getWork(id);
  }

  beginAttempt(workId: string) {
    return this.attempts.beginAttempt(workId);
  }

  guard(fence: AttemptFence) {
    return this.attempts.guard(fence);
  }

  fenceInterrupted(reason = 'PROCESS_RESTART') {
    return this.attempts.fenceInterrupted(reason);
  }

  takeOver(workId: string) {
    return this.attempts.takeOver(workId);
  }

  checkpoint(fence: AttemptFence, payload: unknown) {
    return this.attempts.checkpoint(fence, payload);
  }

  event(fence: AttemptFence, payload: unknown) {
    return this.attempts.event(fence, payload);
  }

  stageCandidate(fence: AttemptFence, bytes: Uint8Array) {
    return this.publication.stageCandidate(fence, bytes);
  }

  publishCandidate(fence: AttemptFence, bytes: Uint8Array) {
    return this.publication.publishCandidate(fence, bytes);
  }

  pause(workId: string) {
    return this.attempts.pause(workId);
  }

  resume(workId: string) {
    return this.attempts.resume(workId);
  }

  abort(workId: string) {
    return this.attempts.abort(workId);
  }

  requestRevision(sourceWorkId: string, notes: unknown) {
    return this.attempts.requestRevision(sourceWorkId, notes);
  }

  revisionNotes(workId: string) {
    return this.attempts.revisionNotes(workId);
  }

  todayRows() {
    return this.attempts.todayRows();
  }

  release(fence: AttemptFence, state: 'WAITING_MODEL' | 'RETRYING', reason: string, nextAction: string) {
    return this.attempts.release(fence, state, reason, nextAction);
  }

  markStale(workId: string, reason: string) {
    return this.attempts.markStale(workId, reason);
  }

  wait(workId: string, reason: string, nextAction: string, state: 'WAITING_MODEL' | 'NEEDS_YOU' = 'WAITING_MODEL') {
    return this.attempts.wait(workId, reason, nextAction, state);
  }

  park(fence: AttemptFence, reason: string, nextAction: string) {
    return this.attempts.park(fence, reason, nextAction);
  }

  beginVerification(fence: AttemptFence) {
    return this.attempts.beginVerification(fence);
  }

  completeVerification(
    fence: AttemptFence,
    nextState: 'PREPARED_PRIVATE' | 'DRAFT_INCOMPLETE',
    nextAction: string,
  ) {
    return this.attempts.completeVerification(fence, nextState, nextAction);
  }

  publishVerified(request: PublishVerifiedRequest) {
    return this.publication.publishVerified(request);
  }

  verificationReport(artifactId: string) {
    return this.publication.report(artifactId);
  }

  latestArtifact(workId: string) {
    return this.publication.latestArtifact(workId);
  }

  artifacts(workId: string) {
    return this.publication.artifacts(workId);
  }

  reconcile() {
    return this.publication.reconcile();
  }
}
