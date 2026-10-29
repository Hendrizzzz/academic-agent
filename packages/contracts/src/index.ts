export * from './states.ts';
export * from './records.ts';
export type {
  CandidateContent,
  CandidateReference,
  ProgressDocument,
  ReferencesDocument,
} from './candidate.ts';
export interface AttemptFence {
  workId: string;
  attemptId: string;
  attemptSeq: number;
  requirementRevisionId: string;
  ownershipEpoch: number;
}
