import type { RouteEvidence } from '../../../apps/agent/src/workers/opencode/eligibility.ts';
import { classifiedConfigKeys } from '../../../apps/agent/src/workers/opencode/eligibility.ts';

// Entirely synthetic. These facts are not live connection, permission or billing proof.
export function routeEvidence(): RouteEvidence {
  const checked = Date.now();
  const checkedAt = new Date(checked).toISOString();
  return {
    source: 'SANITIZED_FIXTURE',
    checkedAt,
    expiresAt: new Date(checked + 60000).toISOString(),
    executable: { path: 'C:\\fixture\\opencode.exe', version: '2.1.4', sha256: 'a'.repeat(64) },
    schemaDigest: 'e'.repeat(64),
    config: {
      digest: 'b'.repeat(64),
      expectedDigest: 'b'.repeat(64),
      schemaKeys: [...classifiedConfigKeys],
      sourcesVerified: true,
      effectivePoliciesVerified: true,
      privateServerVerified: true,
      integrationsDisabled: true,
      unpinnedDelegationDenied: true,
      defaultModel: 'fixture/free',
      policyDigest: 'c'.repeat(64),
    },
    catalog: [
      {
        id: 'free',
        providerID: 'fixture',
        enabled: true,
        cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }],
        capabilities: { tools: true, input: ['text'], output: ['text'] },
        limit: { context: 100000, output: 10000 },
      },
    ],
    catalogDigest: 'd'.repeat(64),
    catalogPriceSourceVerified: true,
    allowedProviders: ['fixture'],
    account: {
      providerId: 'fixture',
      accountId: 'synthetic-account',
      connected: true,
      entitled: true,
      authMethod: 'synthetic',
      billingExposure: 'NO_CHARGE_CAPABILITY',
      billingEvidenceSource: 'synthetic-fixture',
      checkedAt,
      dataHandling: {
        retention: 'none',
        training: 'none',
        region: 'synthetic',
        sourceUrl: 'https://example.invalid/synthetic-terms',
        checkedAt,
        accountTier: 'synthetic',
        unknownFields: [],
      },
    },
    routes: [
      'root',
      'session',
      'build',
      'general',
      'explore',
      'subagent',
      'compaction',
      'title',
      'summary',
    ].map((purpose) => ({
      purpose,
      providerId: 'fixture',
      modelId: 'free',
      pinVerified: true,
      disabled: false,
    })),
    callGraphComplete: true,
    closure: {
      verified: true,
      usableModels: ['fixture/free'],
      defaultModel: 'fixture/free',
      paidSessionCreationRejected: true,
      paidSwitchRejected: true,
      configDigest: 'b'.repeat(64),
      catalogDigest: 'd'.repeat(64),
    },
    audit: { schemaVerified: true, identitiesAvailable: true, tokensAndCostsAvailable: true },
    capabilities: { healthy: true, requiredToolsVerified: true, permissionRepliesVerified: true },
  };
}
