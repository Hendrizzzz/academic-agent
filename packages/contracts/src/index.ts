export * from './states.ts';
export interface AttemptFence {
  workId: string;
  attemptId: string;
  attemptSeq: number;
  requirementRevisionId: string;
  ownershipEpoch: number;
}
