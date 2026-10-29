export interface CandidateReference {
  id: string;
  packetReferenceId: string;
  title: string;
  locator: string;
}

export interface ReferencesDocument {
  schemaVersion: 1;
  references: CandidateReference[];
}

export interface ProgressDocument {
  schemaVersion: 1;
  requirementRevisionId: string;
  outline: { id: string; title: string }[];
  completedSections: { id: string; contentHash: string }[];
  openIssues: { criterionId: string; reason: string }[];
  lastStage: 'UNDERSTANDING' | 'READY_TO_PREPARE' | 'PREPARING' | 'VERIFYING';
  nextAction: string;
}

export interface CandidateContent {
  content: string;
  references: ReferencesDocument;
  progress: ProgressDocument;
}
