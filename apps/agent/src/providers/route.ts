import { randomUUID } from 'node:crypto';
import { digest, requestBinding } from '../workers/opencode/eligibility.ts';
import type { RouteBlocked } from '../workers/opencode/eligibility.ts';
import type { ProviderRouteRequest, ProviderSettings, ProviderStatus, RouteHandle } from './types.ts';

// The neutral route gate for every non-OpenCode provider. Same rules as the OpenCode gate where they
// apply: a provider the student did not enable is never eligible; unknown cost is blocked; pay-per-use
// needs the student's opt-in for that provider and a limit not yet reached; real coursework needs known
// data terms; a context window too small for the packet is refused, never silently cut. A route handle
// is an in-memory object: a serialized copy, or one issued for another request, grants nothing.

export const ROUTE_TTL_MS = 30 * 60 * 1000;
export const BYTES_PER_TOKEN = 3;

export interface RouteFacts {
  status: ProviderStatus;
  settings: ProviderSettings;
  spentMicroUsd: number;
}

const issued = new WeakMap<RouteHandle, { requestDigest: string; facts: () => RouteFacts }>();

function blocked(reason: string): RouteBlocked {
  return { status: 'BLOCKED', reason };
}
function waiting(reason: string): RouteBlocked {
  return { status: 'WAITING_MODEL', reason };
}

export function gateProvider(facts: RouteFacts, request: Pick<ProviderRouteRequest, 'providerId' | 'material' | 'requiredContext'>): RouteBlocked | undefined {
  const { status, settings } = facts;
  if (status.providerId !== request.providerId || !settings.order.includes(request.providerId)) return blocked('PROVIDER_DISABLED');
  if (!status.available) return waiting('PROVIDER_UNAVAILABLE');
  if (status.connection === 'NOT_SIGNED_IN') return waiting('PROVIDER_NOT_SIGNED_IN');
  if (status.connection === 'LIMIT_REACHED') return waiting('PROVIDER_LIMIT_REACHED');
  if (status.connection !== 'CONNECTED') return waiting('CONNECTION_NOT_TESTED');
  if (status.cost === 'UNKNOWN') return blocked('UNKNOWN_COST');
  if (status.cost === 'PAY_PER_USE') {
    const paid = settings.payPerUse[request.providerId];
    if (!paid || !(paid.limitMicroUsd > 0)) return blocked('PAID_NOT_ENABLED');
    if (facts.spentMicroUsd >= paid.limitMicroUsd) return waiting('SPENDING_LIMIT_REACHED');
  }
  if (request.material === 'COURSEWORK' && !status.dataTerms) return blocked('DATA_TERMS_UNKNOWN');
  // requiredContext is a byte bound; a token holds at least three bytes of ordinary text.
  if (!status.contextTokens || status.contextTokens * BYTES_PER_TOKEN < request.requiredContext) return blocked('CONTEXT_TOO_SMALL');
  return undefined;
}

export function checkProviderRoute(
  facts: () => RouteFacts,
  request: ProviderRouteRequest,
  source: RouteHandle['source'] = 'LIVE_METADATA',
): RouteHandle | RouteBlocked {
  const current = facts();
  const refusal = gateProvider(current, request);
  if (refusal) return refusal;
  let binding: ReturnType<typeof requestBinding>;
  try {
    binding = requestBinding(request);
  } catch {
    return blocked('MATERIAL_NOT_AUTHORIZED');
  }
  const checkedAt = new Date();
  const route: RouteHandle = Object.freeze({
    status: 'ELIGIBLE',
    id: randomUUID(),
    source,
    evidenceDigest: digest({ providerId: current.status.providerId, version: current.status.version, cost: current.status.cost, terms: current.status.dataTerms }),
    requestDigest: binding.digest,
    documentScope: binding.documentScope,
    material: binding.material,
    grantDigest: binding.grantDigest,
    requiredInput: binding.requiredInput,
    requiredContext: binding.requiredContext,
    providerId: request.providerId,
    modelId: request.modelId,
    accountId: `${request.providerId}-own-sign-in`,
    checkedAt: checkedAt.toISOString(),
    expiresAt: new Date(checkedAt.getTime() + ROUTE_TTL_MS).toISOString(),
  });
  issued.set(route, { requestDigest: binding.digest, facts });
  return route;
}

// Re-evaluated before every packet read and every prompt: the student may have turned the provider off,
// it may have signed out, or the spending limit may now be reached.
export function assertCurrentProviderRoute(
  route: RouteHandle,
  dispatchRequest: unknown,
  requiredSource: RouteHandle['source'] = 'LIVE_METADATA',
): RouteHandle {
  const entry = issued.get(route);
  if (!entry) throw new Error('UNTRUSTED_ROUTE');
  if (route.source !== requiredSource) throw new Error('FIXTURE_ROUTE');
  let binding: ReturnType<typeof requestBinding>;
  try {
    binding = requestBinding(dispatchRequest);
  } catch {
    throw new Error('ROUTE_SCOPE_MISMATCH');
  }
  if (binding.digest !== entry.requestDigest) throw new Error('ROUTE_SCOPE_MISMATCH');
  if (Date.parse(route.expiresAt) <= Date.now()) throw new Error('STALE_ROUTE');
  const refusal = gateProvider(entry.facts(), dispatchRequest as ProviderRouteRequest);
  if (refusal) throw new Error(refusal.reason);
  return route;
}

export function isProviderRoute(route: RouteHandle): boolean {
  return issued.has(route);
}
