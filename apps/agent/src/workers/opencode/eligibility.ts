import { createHash, randomUUID } from 'node:crypto';
import { classifyCost, modelKey, parseCatalog } from './catalog.ts';
import type { CatalogModel } from './catalog.ts';
import type { ExecutableIdentity } from './private-server.ts';

// Keep this aligned with the classified v2.1.4 CONTRACTS table. The exported
// array is immutable; callers cannot extend the gate's allowlist.
export const classifiedConfigKeys = Object.freeze([
  '$schema',
  'shell',
  'model',
  'default_agent',
  'update',
  'share',
  'enterprise',
  'username',
  'permissions',
  'policies',
  'agents',
  'snapshots',
  'watcher',
  'formatter',
  'lsp',
  'media',
  'tool_output',
  'mcp',
  'compaction',
  'skills',
  'commands',
  'instructions',
  'references',
  'websearch',
  'plugins',
  'worktree',
  'warming',
  'providers',
  'experimental',
]);

export interface DataHandling {
  retention: string | null;
  training: string | null;
  region: string | null;
  sourceUrl: string;
  checkedAt: string;
  accountTier: string;
  unknownFields: string[];
}

export interface RouteEvidence {
  source: 'SANITIZED_FIXTURE' | 'LIVE_METADATA';
  checkedAt: string;
  expiresAt: string;
  executable: ExecutableIdentity;
  config: {
    digest: string;
    expectedDigest: string;
    schemaKeys: string[];
    sourcesVerified: boolean;
    effectivePoliciesVerified: boolean;
    privateServerVerified: boolean;
    integrationsDisabled: boolean;
    unpinnedDelegationDenied: boolean;
    defaultModel: string;
    policyDigest: string;
  };
  catalog: CatalogModel[];
  catalogDigest: string;
  catalogPriceSourceVerified: boolean;
  allowedProviders: string[];
  account: {
    providerId: string;
    accountId: string;
    connected: boolean;
    entitled: boolean;
    authMethod: string;
    billingExposure: 'NO_CHARGE_CAPABILITY' | 'EXPOSED' | 'UNKNOWN';
    billingEvidenceSource: string;
    checkedAt: string;
    dataHandling: DataHandling;
  };
  routes: {
    purpose: string;
    providerId: string;
    modelId: string;
    pinVerified: boolean;
    disabled: boolean;
  }[];
  callGraphComplete: boolean;
  closure: {
    verified: boolean;
    usableModels: string[];
    defaultModel: string;
    paidSessionCreationRejected: boolean;
    paidSwitchRejected: boolean;
    configDigest: string;
    catalogDigest: string;
  };
  audit: {
    schemaVerified: boolean;
    identitiesAvailable: boolean;
    tokensAndCostsAvailable: boolean;
  };
  capabilities: {
    healthy: boolean;
    requiredToolsVerified: boolean;
    permissionRepliesVerified: boolean;
  };
}

export interface RouteRequest {
  providerId: string;
  modelId: string;
  material: 'COURSEWORK' | 'SYNTHETIC_PUBLIC';
  publicSyntheticGrant?: string;
  requiredInput: string[];
  requiredContext: number;
  evidence: RouteEvidence;
}

export interface EligibleRoute {
  readonly status: 'ELIGIBLE';
  readonly id: string;
  readonly source: RouteEvidence['source'];
  readonly evidenceDigest: string;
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

const issuedRoutes = new WeakMap<EligibleRoute, string>();
const requiredPurposes = [
  'root',
  'session',
  'build',
  'general',
  'explore',
  'subagent',
  'compaction',
  'title',
  'summary',
];
const hash = /^[a-f0-9]{64}$/;

export function digest(value: unknown): string {
  function canonical(item: unknown): unknown {
    if (Array.isArray(item)) return item.map(canonical);
    if (item && typeof item === 'object') {
      return Object.fromEntries(
        Object.entries(item)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, entry]) => [key, canonical(entry)]),
      );
    }
    return item;
  }
  return createHash('sha256')
    .update(JSON.stringify(canonical(value)))
    .digest('hex');
}

function blocked(reason: string): RouteBlocked {
  return { status: 'BLOCKED', reason };
}
function waiting(reason: string): RouteBlocked {
  return { status: 'WAITING_MODEL', reason };
}

function fresh(evidence: RouteEvidence): boolean {
  const checked = Date.parse(evidence.checkedAt),
    expiry = Date.parse(evidence.expiresAt),
    time = Date.now();
  return (
    Number.isFinite(checked) &&
    Number.isFinite(expiry) &&
    checked <= time + 1000 &&
    expiry > time &&
    expiry > checked &&
    time - checked <= 60000 &&
    expiry - checked <= 60000
  );
}

function closedCatalog(evidence: RouteEvidence, models: CatalogModel[]): boolean {
  const closure = evidence.closure;
  const usable = models.filter(
    (model) => model.enabled && evidence.allowedProviders.includes(model.providerID),
  );
  const actual = new Set(usable.map(modelKey)),
    claimed = new Set(closure.usableModels);
  return (
    closure.verified &&
    closure.configDigest === evidence.config.digest &&
    closure.catalogDigest === evidence.catalogDigest &&
    closure.defaultModel === evidence.config.defaultModel &&
    closure.paidSessionCreationRejected &&
    closure.paidSwitchRejected &&
    usable.length > 0 &&
    usable.every((model) => classifyCost(model.cost) === 'FREE') &&
    actual.size === claimed.size &&
    [...actual].every((key) => claimed.has(key)) &&
    actual.has(closure.defaultModel)
  );
}

export function checkRoute(request: RouteRequest): EligibleRoute | RouteBlocked {
  try {
    const evidence = request.evidence;
    if (!fresh(evidence)) return waiting('STALE_EVIDENCE');
    if (evidence.executable.version !== '2.1.4' || !hash.test(evidence.executable.sha256))
      return blocked('UNVERIFIED_EXECUTABLE');
    const config = evidence.config;
    if (
      !hash.test(config.digest) ||
      config.digest !== config.expectedDigest ||
      !hash.test(config.policyDigest) ||
      config.schemaKeys.length !== classifiedConfigKeys.length ||
      new Set(config.schemaKeys).size !== classifiedConfigKeys.length ||
      config.schemaKeys.some((key) => !classifiedConfigKeys.includes(key)) ||
      !config.sourcesVerified ||
      !config.effectivePoliciesVerified ||
      !config.privateServerVerified ||
      !config.integrationsDisabled ||
      !config.unpinnedDelegationDenied
    )
      return blocked('UNVERIFIED_CONFIG');
    if (
      evidence.allowedProviders.length !== 1 ||
      evidence.allowedProviders[0] !== request.providerId
    )
      return blocked('UNAPPROVED_PROVIDER');
    const models = parseCatalog(evidence.catalog);
    const account = evidence.account;
    if (
      !account.connected ||
      !account.accountId ||
      account.providerId !== request.providerId ||
      !account.authMethod
    )
      return waiting('PROVIDER_NOT_CONNECTED');
    if (!account.entitled) return waiting('PROVIDER_NOT_ENTITLED');
    const selected = models.find(
      (model) => model.id === request.modelId && model.providerID === request.providerId,
    );
    if (!selected?.enabled || !evidence.capabilities.healthy) return waiting('MODEL_UNAVAILABLE');
    if (!evidence.catalogPriceSourceVerified || !hash.test(evidence.catalogDigest))
      return blocked('UNKNOWN_COST');
    const price = classifyCost(selected.cost);
    if (price !== 'FREE') return blocked(price);
    const freeKeys = new Set(
      models
        .filter(
          (model) =>
            model.enabled &&
            evidence.allowedProviders.includes(model.providerID) &&
            classifyCost(model.cost) === 'FREE',
        )
        .map(modelKey),
    );
    if (!freeKeys.has(config.defaultModel)) return blocked('DEFAULT_OUTSIDE_FREE_SET');
    const purposes = new Set(evidence.routes.map((route) => route.purpose));
    if (
      !evidence.callGraphComplete ||
      !requiredPurposes.every((purpose) => purposes.has(purpose)) ||
      evidence.routes.some((route) => !route.pinVerified)
    )
      return blocked('UNVERIFIED_CALL_GRAPH');
    for (const route of evidence.routes) {
      if (route.disabled) continue;
      if (!evidence.allowedProviders.includes(route.providerId))
        return blocked('UNAPPROVED_HELPER');
      const helper = models.find(
        (model) => model.id === route.modelId && model.providerID === route.providerId,
      );
      if (!helper?.enabled || classifyCost(helper.cost) !== 'FREE') return blocked('PAID_HELPER');
    }
    const closure = closedCatalog(evidence, models);
    const noCharge =
      account.billingExposure === 'NO_CHARGE_CAPABILITY' && Boolean(account.billingEvidenceSource);
    const mixed = models.some(
      (model) => model.providerID === request.providerId && classifyCost(model.cost) !== 'FREE',
    );
    if (!noCharge && mixed && !closure) return blocked('MIXED_PROVIDER_NOT_CONFINED');
    if (!noCharge && !closure) return blocked('FIRST_RUN_NOT_PREVENTATIVELY_SAFE');
    if (
      !evidence.audit.schemaVerified ||
      !evidence.audit.identitiesAvailable ||
      !evidence.audit.tokensAndCostsAvailable
    )
      return blocked('UNVERIFIED_AUDIT');
    if (
      !evidence.capabilities.requiredToolsVerified ||
      !evidence.capabilities.permissionRepliesVerified ||
      !selected.capabilities.tools ||
      !request.requiredInput.every((input) => selected.capabilities.input.includes(input)) ||
      !Number.isSafeInteger(request.requiredContext) ||
      request.requiredContext <= 0 ||
      request.requiredContext > (selected.limit.input ?? selected.limit.context)
    )
      return blocked('MISSING_CAPABILITY');
    const terms = account.dataHandling;
    if (request.material === 'COURSEWORK') {
      if (
        !terms.retention ||
        !terms.training ||
        terms.unknownFields.length > 0 ||
        !terms.sourceUrl ||
        !Number.isFinite(Date.parse(terms.checkedAt)) ||
        !terms.accountTier
      )
        return blocked('DATA_TERMS_UNKNOWN');
    } else if (request.material !== 'SYNTHETIC_PUBLIC' || !request.publicSyntheticGrant) {
      return blocked('MATERIAL_NOT_AUTHORIZED');
    }
    const evidenceDigest = digest(evidence);
    const route: EligibleRoute = Object.freeze({
      status: 'ELIGIBLE',
      id: randomUUID(),
      source: evidence.source,
      evidenceDigest,
      providerId: request.providerId,
      modelId: request.modelId,
      accountId: account.accountId,
      executableHash: evidence.executable.sha256,
      configDigest: config.digest,
      catalogDigest: evidence.catalogDigest,
      checkedAt: evidence.checkedAt,
      expiresAt: evidence.expiresAt,
    });
    issuedRoutes.set(route, evidenceDigest);
    return route;
  } catch {
    return blocked('INVALID_ROUTE_EVIDENCE');
  }
}

// The renderer/worker cannot serialize an EligibleRoute into authority. Only
// engine-issued in-memory handles work, against freshly refreshed trusted facts.
export function assertCurrentRoute(route: EligibleRoute, current: RouteEvidence): EligibleRoute {
  const issued = issuedRoutes.get(route);
  if (!issued) throw new Error('UNTRUSTED_ROUTE');
  if (!fresh(current) || Date.parse(route.expiresAt) <= Date.now()) throw new Error('STALE_ROUTE');
  if (issued !== digest(current)) throw new Error('ROUTE_DRIFT');
  return route;
}
