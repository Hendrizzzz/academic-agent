// Shapes of the engine read models the UI renders. Presentational components take these as props.

export interface TodayItem {
  course?: string;
  title: string | null;
  due: string | null;
  workId: string;
  projectId: string;
  requirementRevisionId: string;
  action: string;
  state: string;
  reason: string | null;
  nextAction: string | null;
  updatedAt: string;
  recordVersion: number;
  artifact: { artifactId: string; readiness: string; sha256: string } | null;
}

export interface CriterionView {
  id: string;
  mandatory: boolean;
  status: 'PASS' | 'FAIL' | 'UNKNOWN';
  reason: string;
  located: number;
}

export interface FolioView {
  assignment?: (Omit<import('../../../packages/contracts/src/intake.ts').AssignmentInput, 'due'> &
    { due: string | null; source?: string; coverage?: string }) | null;
  work: {
    title?: string | null;
    due?: string | null;
    workId: string;
    state: string;
    reason: string | null;
    nextAction: string | null;
    requirementRevisionId: string;
    recordVersion: number;
  };
  revision: { notes: string; source_work_id: string; parent_artifact_id: string | null } | null;
  artifact: {
    artifactId: string;
    readiness: 'PREPARED_PRIVATE' | 'DRAFT_INCOMPLETE';
    sha256: string;
    parentArtifactId: string | null;
    previewPages: number;
    report: {
      mandatory: string;
      unresolved: string[];
      limitations: string[];
      visual: { status: string; reason: string };
      criteria: CriterionView[];
      checks: { pass: number; fail: number; unknown: number };
      brief: string;
    } | null;
  } | null;
}

export interface ModelAccessView {
  connection: string;
  freeRoute: string;
  billing: string;
  dataTerms: string;
  detail: string;
}

// Plain-language state labels. DRAFT_INCOMPLETE is never worded like prepared work.
export const STATE_LABEL: Record<string, string> = {
  READY_TO_PREPARE: 'Queued',
  PREPARING: 'Working',
  VERIFYING: 'Checking',
  PREPARED_PRIVATE: 'Prepared (private)',
  DRAFT_INCOMPLETE: 'Draft, not ready',
  WAITING_SOURCE: 'Waiting for source materials',
  WAITING_MODEL: 'Waiting for a model',
  PAUSED: 'Paused',
  RETRYING: 'Will retry',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
  STALE: 'Out of date',
};
