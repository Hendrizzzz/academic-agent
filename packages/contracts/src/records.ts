// Transport validation is separate; these types describe durable, profile-scoped data.
export interface RecordEnvelope<T> {
  id: string; profileId: string; schemaVersion: number;
  createdAt: string; updatedAt: string; data: T;
}
export type SourceIdentity =
  | { kind: 'import'; importId: string; originLabel: string }
  | { kind: 'native'; provider: string; verifiedAccountId: string; courseId: string; surface: string; nativeId: string };
export interface SourceObservation {
  identity: SourceIdentity; url: string | null;
  snapshot: { path: string; sha256: string }; observedAt: string;
  permission: string; freshness: string; pagination: { complete: boolean; cursor?: string };
  coverage: string[]; parentIds: string[];
}
export interface ProjectContext {
  accountId: string | null; courseId: string | null; dependencies: string[];
  instructions: string[]; decisions: string[]; nextAction: string | null;
  context: { id: string; observationIds: string[]; text: string; correctsId: string | null; tombstone: boolean }[];
}
export interface RequirementData {
  origin: 'formal' | 'inferred'; observationIds: string[];
  sourceSpans: { observationId: string; page?: number; start?: number; end?: number }[];
  criteria: string[]; due: { instant: string | null; dateOnly: string | null; timeZone: string | null };
  confidence: number | null; conflicts: string[]; policyRequirements: string[]; humanRequirements: string[];
}
