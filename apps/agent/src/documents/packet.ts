import type { DocumentScope } from './grants.ts';
import type {
  EligibleRoute,
  RouteEvidence,
  RouteRequest,
} from '../workers/opencode/eligibility.ts';
import type { ProviderRouteRequest, RouteHandle } from '../providers/types.ts';

export interface SnapshotFile {
  path: string;
  sha256: string;
  bytes: number;
}

export interface SelectedDocument {
  id: string;
  role: 'ASSIGNMENT' | 'RUBRIC' | 'REFERENCE' | 'PRIOR_WORK' | 'CONTEXT';
  classification: 'RELEVANT';
  title: string;
  locator: string;
  original: SnapshotFile;
  extracted: SnapshotFile;
  includeOriginal: boolean;
}

// Supplied by the trusted engine from authorized source/revision records. Source
// text and IPC clients cannot issue these authorizations or register work orders.
export interface DocumentAuthorization {
  authority: 'STANDING_RELEVANT_DOCUMENTS';
  authorizationId: string;
  profileId: string;
  projectId: string;
  requirementRevisionId: string;
  workOrderId: string;
  providerId: string;
  accountId: string;
  material: 'COURSEWORK' | 'SYNTHETIC_PUBLIC';
  expiresAt: string;
  destination: { mode: 'LOCAL_ONLY'; projectId: string };
  exclusions: string[];
  limits: { maxFileBytes: number; maxPacketBytes: number; reservedContextTokens: number };
  documents: SelectedDocument[];
}

export interface DocumentGrant {
  readonly id: string;
  readonly digest: string;
}

export interface PacketManifest {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly digest: string;
  readonly source: RouteEvidence['source'];
  readonly workOrderId: string;
  readonly routeId: string;
  readonly routeDigest: string;
  readonly grantDigest: string;
  readonly documentScope: Readonly<DocumentScope>;
  readonly destination: Readonly<DocumentAuthorization['destination']>;
  readonly documents: readonly Readonly<SelectedDocument>[];
  readonly exclusions: readonly string[];
  readonly transfer: 'CAPTURED_PRIVATE_NOT_DISPATCHED';
}

export interface PacketDocument {
  id: string;
  extracted: Buffer;
  original?: Buffer;
}

export interface PacketBrokerDependencies {
  profileRoot: string;
  profileId: string;
  source?: RouteEvidence['source'];
  workOrder: (workOrderId: string) => DocumentGrant | undefined;
  route: (routeId: string) =>
    | {
        route: EligibleRoute;
        evidence: RouteEvidence;
        request: RouteRequest;
      }
    | { route: RouteHandle; request: ProviderRouteRequest }
    | undefined;
}
