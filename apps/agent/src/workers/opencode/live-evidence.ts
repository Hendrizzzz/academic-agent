import { classifyCost, modelKey, object, parseCatalog, unwrap } from './catalog.ts';
import type { CatalogModel } from './catalog.ts';
import { digest, requiredPurposes } from './eligibility.ts';
import type { RouteEvidence } from './eligibility.ts';
import type { ExecutableIdentity } from './private-server.ts';
import type { inspectCapabilities } from './capabilities.ts';
import { normalizeConfiguration } from './configuration.ts';
import type { buildConfiguration } from './configuration.ts';

// Builds LIVE_METADATA route evidence ONLY from observations the engine made itself. Owner
// decision (2026-11-01): declaration-derived flags (tools, permission replies, audit schema) come
// from the digest-approved OpenAPI and are re-verified per message by runPrompt; closure is
// never claimed (v2.1.4 does not reject paid selection); billing comes from an owner attestation
// no older than 24 hours; data terms are not observed, so coursework stays refused. Anything
// unobserved is false/UNKNOWN. This module cannot make a route eligible by itself: checkRoute
// still demands the owned approved executable, schema, profile and every other gate.

const ATTESTATION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const EVIDENCE_TTL_MS = 55_000;

export interface OwnerBillingAttestation {
  accountLabel: string;
  billingExposure: 'NO_CHARGE_CAPABILITY' | 'EXPOSED' | 'UNKNOWN';
  evidenceSource: string;
  observedAt: string;
  termsUrl: string;
}

export interface LiveObservations {
  now: number;
  executable: ExecutableIdentity;
  capabilities: ReturnType<typeof inspectCapabilities>;
  auditSchema: { identities: boolean; tokensAndCosts: boolean };
  // Result of verifyConfigurationSources over the live /api/config read-back; undefined if it failed.
  sources: { verified: boolean; configurationDigest: string } | undefined;
  configuration: ReturnType<typeof buildConfiguration>;
  catalog: CatalogModel[];
  // Unwrapped /api/provider entries.
  providers: unknown;
  healthy: boolean;
  // The engine injected a stored credential into this private server's environment.
  credentialConnected: boolean;
  attestation: OwnerBillingAttestation;
}

function invalid(): never {
  throw new Error('LIVE_EVIDENCE_INVALID');
}

export function buildLiveEvidence(input: LiveObservations): RouteEvidence {
  const configuration = input.configuration as unknown as Record<string, unknown>;
  const model = typeof configuration.model === 'string' ? configuration.model : '';
  const slash = model.indexOf('/');
  if (slash < 1 || slash === model.length - 1) return invalid();
  const providerId = model.slice(0, slash);
  const modelId = model.slice(slash + 1);
  const attestation = input.attestation;
  const observed = Date.parse(attestation.observedAt);
  if (
    !attestation.accountLabel ||
    attestation.accountLabel.length > 128 ||
    !['NO_CHARGE_CAPABILITY', 'EXPOSED', 'UNKNOWN'].includes(attestation.billingExposure) ||
    !attestation.evidenceSource ||
    !Number.isFinite(observed) ||
    !/^https:\/\//.test(attestation.termsUrl)
  )
    return invalid();
  const catalog = parseCatalog(input.catalog);
  if (catalog.length === 0) return invalid();

  const agents = object(configuration.agents) ?? {};
  const policies = Array.isArray(configuration.policies) ? (configuration.policies as { action: string; resource: string; effect: string }[]) : [];
  const pinned = (name: string) => {
    const agent = object(agents[name]);
    return agent?.model === model && agent?.disabled === false;
  };
  const purposeAgent: Record<string, string> = {
    root: 'academic',
    session: 'academic',
    build: 'build',
    general: 'general',
    explore: 'explore',
    subagent: 'general',
    compaction: 'compaction',
    title: 'title',
    summary: 'summary',
  };
  const routes = requiredPurposes.map((purpose) => ({
    purpose,
    providerId,
    modelId,
    pinVerified: pinned(purposeAgent[purpose]),
    disabled: false,
  }));
  const allPinned = routes.every((route) => route.pinVerified) && Object.keys(agents).every(pinned);
  const denyAll = policies.some((policy) => policy.action === 'tool.use' && policy.resource === '*' && policy.effect === 'deny');
  const noIntegrations =
    Object.keys(object(object(configuration.mcp)?.servers) ?? { x: 1 }).length === 0 &&
    Array.isArray(configuration.plugins) &&
    configuration.plugins.length === 0 &&
    Array.isArray(configuration.skills) &&
    configuration.skills.length === 0 &&
    Object.keys(object(configuration.commands) ?? { x: 1 }).length === 0 &&
    configuration.websearch === false;

  const providerListed =
    Array.isArray(input.providers) && (input.providers as Record<string, unknown>[]).some((entry) => entry?.id === providerId);
  const attestationFresh = observed <= input.now && input.now - observed <= ATTESTATION_MAX_AGE_MS;
  const checkedAt = new Date(input.now).toISOString();
  const providerModels = catalog.filter((entry) => entry.providerID === providerId);
  const priceKnown = providerModels.length > 0 && providerModels.filter((entry) => entry.enabled).every((entry) => classifyCost(entry.cost) !== 'UNKNOWN_COST');
  const configDigest = input.sources?.configurationDigest ?? digest(normalizeConfiguration(configuration));
  const catalogDigest = digest(catalog);
  const policyDigest = digest({ policies: configuration.policies, permissions: configuration.permissions });

  return {
    source: 'LIVE_METADATA',
    checkedAt,
    expiresAt: new Date(input.now + EVIDENCE_TTL_MS).toISOString(),
    executable: input.executable,
    schemaDigest: input.capabilities.schemaDigest,
    config: {
      digest: configDigest,
      // The digest of the configuration the engine generated; equal only if the live read-back matched it.
      expectedDigest: input.sources ? digest(normalizeConfiguration(configuration)) : '0'.repeat(64),
      schemaKeys: [...input.capabilities.configKeys],
      sourcesVerified: input.sources?.verified === true,
      effectivePoliciesVerified: input.sources?.verified === true,
      privateServerVerified: input.healthy,
      integrationsDisabled: noIntegrations,
      unpinnedDelegationDenied: denyAll && allPinned,
      defaultModel: model,
      policyDigest,
    },
    catalog,
    catalogDigest,
    catalogPriceSourceVerified: priceKnown,
    allowedProviders: [providerId],
    account: {
      providerId,
      accountId: attestation.accountLabel,
      connected: input.credentialConnected && providerListed,
      // Entitlement is the owner's attestation plus the selected model being enabled in the live catalog.
      entitled: attestation.billingExposure !== 'UNKNOWN' && providerModels.some((entry) => entry.id === modelId && entry.enabled),
      authMethod: 'API_KEY_ENV',
      billingExposure: attestationFresh ? attestation.billingExposure : 'UNKNOWN',
      billingEvidenceSource: attestation.evidenceSource,
      checkedAt,
      dataHandling: {
        retention: null,
        training: null,
        region: null,
        sourceUrl: attestation.termsUrl,
        checkedAt: attestation.observedAt,
        accountTier: 'zen-free',
        unknownFields: ['retention', 'training', 'region'],
      },
    },
    routes,
    callGraphComplete: allPinned,
    closure: {
      verified: false,
      usableModels: catalog.filter((entry) => entry.enabled && entry.providerID === providerId).map(modelKey),
      defaultModel: model,
      paidSessionCreationRejected: false,
      paidSwitchRejected: false,
      configDigest,
      catalogDigest,
    },
    audit: {
      schemaVerified: input.capabilities.auditSchemaDeclared,
      identitiesAvailable: input.auditSchema.identities,
      tokensAndCostsAvailable: input.auditSchema.tokensAndCosts,
    },
    capabilities: {
      healthy: input.healthy,
      requiredToolsVerified: input.capabilities.declarationsOnly === true,
      permissionRepliesVerified: input.capabilities.declarationsOnly === true,
    },
  };
}

// Reads the private server's metadata (no inference) into the observations above. Imported lazily
// by the live smoke so the pure builder stays free of the server module.
export function auditSchemaFrom(openapi: unknown): { identities: boolean; tokensAndCosts: boolean } {
  const schemas = object(object(object(openapi)?.components)?.schemas) ?? {};
  const properties = object(object(schemas['Session.Message.Assistant'])?.properties) ?? {};
  return {
    identities: Object.hasOwn(properties, 'model') && Object.hasOwn(properties, 'agent'),
    tokensAndCosts: Object.hasOwn(properties, 'cost') && Object.hasOwn(properties, 'tokens'),
  };
}

export { unwrap };
