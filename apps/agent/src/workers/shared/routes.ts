import type { DocumentScope } from '../../documents/grants.ts';

export type RouteSource = 'SANITIZED_FIXTURE' | 'LIVE_METADATA';
export type Material = 'COURSEWORK' | 'SYNTHETIC_PUBLIC';

export interface EligibleRoute {
  readonly status: 'ELIGIBLE';
  readonly id: string;
  readonly source: RouteSource;
  readonly evidenceDigest: string;
  readonly requestDigest: string;
  readonly documentScope: Readonly<DocumentScope>;
  readonly material: Material;
  readonly grantDigest: string | null;
  readonly requiredInput: readonly string[];
  readonly requiredContext: number;
  readonly providerId: string;
  readonly modelId: string;
  readonly accountId: string;
  readonly executableHash: string;
  readonly configDigest: string;
  readonly catalogDigest: string;
  readonly checkedAt: string;
  readonly expiresAt: string;
}

export interface RouteBlocked {
  status: 'BLOCKED' | 'WAITING_MODEL';
  reason: string;
}
