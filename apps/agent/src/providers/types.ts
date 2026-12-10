import type { DocumentScope, SyntheticPublicGrant } from '../documents/grants.ts';

// Provider-neutral shapes. Shared code never names a provider or model: adapters describe themselves
// through ProviderStatus and the student's settings decide which of them may run and in what order.

export type CostKind = 'FREE' | 'SUBSCRIPTION' | 'PAY_PER_USE' | 'UNKNOWN';

export interface DataTerms {
  retention: 'none' | 'limited' | 'retained';
  training: 'none' | 'opt-in' | 'used';
  summary: string;
  sourceUrl: string;
  checkedAt: string;
}

export type ConnectionState = 'CONNECTED' | 'NOT_TESTED' | 'NOT_SIGNED_IN' | 'LIMIT_REACHED' | 'UNAVAILABLE';

export interface ProviderStatus {
  providerId: string;
  label: string;
  kind: 'opencode' | 'command' | 'http';
  // Installed/reachable and a supported version.
  available: boolean;
  connection: ConnectionState;
  version: string | null;
  cost: CostKind;
  dataTerms: DataTerms | null;
  contextTokens: number | null;
  // Plain language: what is wrong and what to do next. Null when ready.
  reason: string | null;
}

// Every route the runner and the packet broker accept: OpenCode's EligibleRoute and the neutral
// ProviderRoute both have this shape, and each is only ever issued by its own gate.
export interface RouteHandle {
  readonly status: 'ELIGIBLE';
  readonly id: string;
  readonly source: 'SANITIZED_FIXTURE' | 'LIVE_METADATA';
  readonly evidenceDigest: string;
  readonly requestDigest: string;
  readonly documentScope: Readonly<DocumentScope>;
  readonly material: 'COURSEWORK' | 'SYNTHETIC_PUBLIC';
  readonly grantDigest: string | null;
  readonly requiredInput: readonly string[];
  readonly requiredContext: number;
  readonly providerId: string;
  readonly modelId: string;
  readonly accountId: string;
  readonly checkedAt: string;
  readonly expiresAt: string;
}

export interface ProviderRouteRequest {
  providerId: string;
  modelId: string;
  material: 'COURSEWORK' | 'SYNTHETIC_PUBLIC';
  publicSyntheticGrant?: SyntheticPublicGrant;
  documentScope: DocumentScope;
  requiredInput: string[];
  requiredContext: number;
}

export interface PayPerUse {
  // Spending limit and the student's own price figures, in millionths of a US dollar.
  limitMicroUsd: number;
  inputMicroUsdPerMillionTokens: number;
  outputMicroUsdPerMillionTokens: number;
}

export interface CustomTerms {
  retention: DataTerms['retention'];
  training: DataTerms['training'];
  sourceUrl: string;
}

export type CustomProvider =
  | {
      id: string;
      label: string;
      kind: 'http';
      baseUrl: string;
      model: string;
      contextTokens: number;
      cost: Exclude<CostKind, 'UNKNOWN'>;
      terms: CustomTerms | null;
      apiKeyRef: string | null;
    }
  | {
      id: string;
      label: string;
      kind: 'command';
      executable: string;
      args: string[];
      contextTokens: number;
      cost: Exclude<CostKind, 'UNKNOWN'>;
      terms: CustomTerms | null;
    };

export interface ProviderSettings {
  // Enabled providers, in the student's order. A provider not listed is never called.
  order: string[];
  roles: { writing: string | null; checking: string | null };
  payPerUse: Record<string, PayPerUse>;
  custom: CustomProvider[];
}

// Provider failures that mean "this provider cannot continue now"; the job runner moves on to the
// next enabled provider and keeps every finished section.
export const PROVIDER_UNAVAILABLE = Object.freeze([
  'PROVIDER_NOT_SIGNED_IN',
  'PROVIDER_LIMIT_REACHED',
  'PROVIDER_UNAVAILABLE',
  'SPENDING_LIMIT_REACHED',
  'TOOL_OUTPUT_UNRECOGNIZED',
  'TOOL_VERSION_CHANGED',
]);

export class ProviderError extends Error {
  constructor(code: string) {
    super(code);
    this.name = 'ProviderError';
  }
}
