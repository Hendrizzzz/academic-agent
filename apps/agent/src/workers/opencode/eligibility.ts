import { createHash, randomUUID } from 'node:crypto';
import { classifyCost, modelKey, parseCatalog } from './catalog.ts';
import type { CatalogModel } from './catalog.ts';
import type { ExecutableIdentity } from './private-server.ts';
import { isOwnedExecutable, executableProfileId } from './private-server.ts';
import { approvedRuntime, classifiedConfigKeys } from './identity.ts';
import { copyDocumentScope, publicGrantDigest } from '../../documents/grants.ts';
import type { DocumentScope, SyntheticPublicGrant } from '../../documents/grants.ts';

// Keep this aligned with the classified v2.1.4 CONTRACTS table. The exported
// array is immutable; callers cannot extend the gate's allowlist.
export { classifiedConfigKeys } from './identity.ts';

export interface DataHandling {
  retention: 'none' | 'limited' | 'retained' | null;
  training: 'none' | 'used' | null;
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
  schemaDigest: string;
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
  publicSyntheticGrant?: SyntheticPublicGrant;
  documentScope: DocumentScope;
  requiredInput: string[];
  requiredContext: number;
  evidence: RouteEvidence;
}

export interface EligibleRoute {
  readonly status: 'ELIGIBLE';
  readonly id: string;
  readonly source: RouteEvidence['source'];
  readonly evidenceDigest: string;
  readonly requestDigest: string;
  readonly documentScope: Readonly<DocumentScope>;
  readonly material: RouteRequest['material'];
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

const issuedRoutes = new WeakMap<
  EligibleRoute,
  { evidenceDigest: string; requestDigest: string }
>();
export const requiredPurposes: readonly string[] = Object.freeze([
  'root',
  'session',
  'build',
  'general',
  'explore',
  'subagent',
  'compaction',
  'title',
  'summary',
]);
const hash = /^[a-f0-9]{64}$/;
const ACCOUNT_MAX_AGE_MS = 60000;
const DATA_TERMS_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function recentlyChecked(timestamp: string, maximumAge: number): boolean {
  const checked = Date.parse(timestamp),
    time = Date.now();
  return Number.isFinite(checked) && checked <= time && time - checked <= maximumAge;
}

export function digest(value: unknown): string {
  const ancestors = new Set<object>();
  function canonical(item: unknown): unknown {
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return item;
    if (typeof item === 'number' && Number.isFinite(item)) return item;
    if (
      !item ||
      typeof item !== 'object' ||
      ancestors.has(item) ||
      (!Array.isArray(item) && ![Object.prototype, null].includes(Object.getPrototypeOf(item))) ||
      Reflect.ownKeys(item).some((key) => typeof key === 'symbol')
    )
      throw new Error('NON_JSON_EVIDENCE');
    ancestors.add(item);
    try {
      if (Array.isArray(item)) {
        if (Reflect.ownKeys(item).length !== item.length + 1) throw new Error('NON_JSON_EVIDENCE');
        return Array.from({ length: item.length }, (_, index) => {
          const descriptor = Object.getOwnPropertyDescriptor(item, String(index));
          if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value'))
            throw new Error('NON_JSON_EVIDENCE');
          return canonical(descriptor.value);
        });
      }
      const entries = Object.entries(Object.getOwnPropertyDescriptors(item));
      return Object.fromEntries(
        entries
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, descriptor]) => {
            if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value'))
              throw new Error('NON_JSON_EVIDENCE');
            return [key, canonical(descriptor.value)];
          }),
      );
    } finally {
      ancestors.delete(item);
    }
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

export function requestBinding(value: unknown) {
  if (!value || typeof value !== 'object') throw new Error('MATERIAL_NOT_AUTHORIZED');
  const request = value as RouteRequest;
  const documentScope = copyDocumentScope(request.documentScope);
  if (
    !Array.isArray(request.requiredInput) ||
    request.requiredInput.length === 0 ||
    request.requiredInput.some((input) => typeof input !== 'string') ||
    new Set(request.requiredInput).size !== request.requiredInput.length ||
    !Number.isSafeInteger(request.requiredContext) ||
    request.requiredContext <= 0
  )
    throw new Error('MATERIAL_NOT_AUTHORIZED');
  let grantDigest: string | null = null;
  if (request.material === 'SYNTHETIC_PUBLIC') {
    grantDigest = publicGrantDigest(request.publicSyntheticGrant, documentScope) ?? null;
    if (!grantDigest) throw new Error('MATERIAL_NOT_AUTHORIZED');
  } else if (request.material !== 'COURSEWORK' || request.publicSyntheticGrant !== undefined)
    throw new Error('MATERIAL_NOT_AUTHORIZED');
  const policy = {
    providerId: request.providerId,
    modelId: request.modelId,
    material: request.material,
    documentScope,
    grantDigest,
    requiredInput: Object.freeze([...request.requiredInput].sort()),
    requiredContext: request.requiredContext,
  };
  return { ...policy, digest: digest(policy) };
}

function fresh(evidence: RouteEvidence): boolean {
  const checked = Date.parse(evidence.checkedAt),
    expiry = Date.parse(evidence.expiresAt),
    time = Date.now();
  return (
    Number.isFinite(checked) &&
    Number.isFinite(expiry) &&
    checked <= time &&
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
    if (!['SANITIZED_FIXTURE', 'LIVE_METADATA'].includes(evidence.source))
      return blocked('INVALID_ROUTE_EVIDENCE');
    if (!fresh(evidence)) return waiting('STALE_EVIDENCE');
    if (evidence.executable.version !== '2.1.4' || !hash.test(evidence.executable.sha256))
      return blocked('UNVERIFIED_EXECUTABLE');
    if (
      evidence.source === 'LIVE_METADATA' &&
      (!isOwnedExecutable(evidence.executable) ||
        evidence.executable.sha256 !== approvedRuntime.executableSha256)
    )
      return blocked('UNVERIFIED_EXECUTABLE');
    if (
      !hash.test(evidence.schemaDigest) ||
      (evidence.source === 'LIVE_METADATA' &&
        evidence.schemaDigest !== approvedRuntime.schemaDigest)
    )
      return blocked('UNVERIFIED_SCHEMA');
    if (
      evidence.source === 'LIVE_METADATA' &&
      request.documentScope?.profileId !== executableProfileId(evidence.executable)
    )
      return blocked('PROFILE_SCOPE_MISMATCH');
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
    if (!recentlyChecked(account.checkedAt, ACCOUNT_MAX_AGE_MS))
      return waiting('STALE_ACCOUNT_EVIDENCE');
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
      // Installed disabled-model selection is not a proven reachability barrier.
      // Even a nominally disabled route must resolve to an enabled FREE model.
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
      if (!recentlyChecked(terms.checkedAt, DATA_TERMS_MAX_AGE_MS))
        return blocked('STALE_DATA_TERMS');
      if (
        !['none', 'limited', 'retained'].includes(terms.retention ?? '') ||
        !['none', 'used'].includes(terms.training ?? '') ||
        terms.unknownFields.length > 0 ||
        !terms.sourceUrl ||
        !Number.isFinite(Date.parse(terms.checkedAt)) ||
        !terms.accountTier
      )
        return blocked('DATA_TERMS_UNKNOWN');
    }
    let binding: ReturnType<typeof requestBinding>;
    try {
      binding = requestBinding(request);
    } catch {
      return blocked('MATERIAL_NOT_AUTHORIZED');
    }
    const evidenceDigest = digest(evidence);
    const route: EligibleRoute = Object.freeze({
      status: 'ELIGIBLE',
      id: randomUUID(),
      source: evidence.source,
      evidenceDigest,
      requestDigest: binding.digest,
      documentScope: binding.documentScope,
      material: binding.material,
      grantDigest: binding.grantDigest,
      requiredInput: binding.requiredInput,
      requiredContext: binding.requiredContext,
      providerId: request.providerId,
      modelId: request.modelId,
      accountId: account.accountId,
      executableHash: evidence.executable.sha256,
      configDigest: config.digest,
      catalogDigest: evidence.catalogDigest,
      checkedAt: evidence.checkedAt,
      expiresAt: evidence.expiresAt,
    });
    issuedRoutes.set(route, { evidenceDigest, requestDigest: binding.digest });
    return route;
  } catch {
    return blocked('INVALID_ROUTE_EVIDENCE');
  }
}

// The renderer/worker cannot serialize an EligibleRoute into authority. Only
// engine-issued in-memory handles work, against freshly refreshed trusted facts.
export function assertCurrentRoute(
  route: EligibleRoute,
  current: RouteEvidence,
  dispatchRequest?: unknown,
  requiredSource: RouteEvidence['source'] = 'LIVE_METADATA',
): EligibleRoute {
  const issued = issuedRoutes.get(route);
  if (!issued) throw new Error('UNTRUSTED_ROUTE');
  if (route.source !== requiredSource || current.source !== requiredSource)
    throw new Error('FIXTURE_ROUTE');
  let binding: ReturnType<typeof requestBinding>;
  try {
    binding = requestBinding(dispatchRequest);
  } catch {
    throw new Error('ROUTE_SCOPE_MISMATCH');
  }
  if (binding.digest !== issued.requestDigest) throw new Error('ROUTE_SCOPE_MISMATCH');
  if (!fresh(current) || Date.parse(route.expiresAt) <= Date.now()) throw new Error('STALE_ROUTE');
  if (issued.evidenceDigest !== digest(current)) throw new Error('ROUTE_DRIFT');
  if (
    checkRoute({ ...(dispatchRequest as Omit<RouteRequest, 'evidence'>), evidence: current })
      .status !== 'ELIGIBLE'
  )
    throw new Error('ROUTE_NO_LONGER_ELIGIBLE');
  return route;
}
