import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildConfiguration, normalizeConfiguration } from '../../apps/agent/src/workers/opencode/configuration.ts';
import { checkRoute, classifiedConfigKeys, digest, requiredPurposes } from '../../apps/agent/src/workers/opencode/eligibility.ts';
import { approvedRuntime } from '../../apps/agent/src/workers/opencode/identity.ts';
import { buildLiveEvidence } from '../../apps/agent/src/workers/opencode/live-evidence.ts';
import type { LiveObservations } from '../../apps/agent/src/workers/opencode/live-evidence.ts';

// Synthetic observations in the shape the readers produce from the private server's no-inference
// metadata. These prove how evidence is DERIVED and that every unobserved fact stays unproven;
// they are not live evidence and never satisfy the live gate (the executable is not owned).

const runtimeRoot = join(tmpdir(), 'academic-live-evidence', 'runtime');
const workspace = join(tmpdir(), 'academic-live-evidence', 'workspaces', 'w1');
const freeModel = {
  id: 'free-model',
  providerID: 'opencode',
  enabled: true,
  cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }],
  capabilities: { tools: true, input: ['text'], output: ['text'] },
  limit: { context: 100000, output: 10000 },
};
const configuration = buildConfiguration({ model: 'opencode/free-model', catalog: [freeModel] as never, workspace, runtimeRoot });
const now = Date.now();

function observations(overrides: Partial<LiveObservations> = {}): LiveObservations {
  return {
    now,
    executable: { path: 'C:/synthetic/opencode.exe', version: '2.1.4', sha256: 'a'.repeat(64) } as never,
    capabilities: {
      declarationsOnly: true,
      configKeys: [...classifiedConfigKeys],
      schemaDigest: approvedRuntime.schemaDigest,
      operations: new Map(),
      auditSchemaDeclared: true,
    } as never,
    auditSchema: { identities: true, tokensAndCosts: true },
    sources: { verified: true, configurationDigest: digest(normalizeConfiguration(configuration)) },
    configuration,
    catalog: [freeModel] as never,
    providers: [{ id: 'opencode' }],
    healthy: true,
    credentialConnected: true,
    attestation: {
      accountLabel: 'dedicated-zen-account',
      billingExposure: 'NO_CHARGE_CAPABILITY',
      evidenceSource: 'OWNER_ATTESTED_BILLING_PAGE',
      observedAt: new Date(now - 3_600_000).toISOString(),
      termsUrl: 'https://opencode.ai/docs/zen/',
    },
    ...overrides,
  };
}

test('evidence-is-derived-from-observations-and-leaves-unobserved-facts-unproven', () => {
  const evidence = buildLiveEvidence(observations());
  assert.equal(evidence.source, 'LIVE_METADATA');
  assert.ok(Date.parse(evidence.expiresAt) - Date.parse(evidence.checkedAt) <= 60_000);
  assert.deepEqual(evidence.allowedProviders, ['opencode']);
  assert.equal(evidence.config.defaultModel, 'opencode/free-model');
  assert.equal(evidence.config.digest, evidence.config.expectedDigest);
  assert.equal(evidence.config.sourcesVerified, true);
  assert.equal(evidence.config.effectivePoliciesVerified, true);
  assert.equal(evidence.config.integrationsDisabled, true);
  assert.equal(evidence.config.unpinnedDelegationDenied, true);
  assert.deepEqual([...new Set(evidence.routes.map((route) => route.purpose))].sort(), [...requiredPurposes].sort());
  assert.ok(evidence.routes.every((route) => route.pinVerified && route.modelId === 'free-model'));
  assert.equal(evidence.callGraphComplete, true);
  assert.equal(evidence.catalogPriceSourceVerified, true);
  assert.equal(evidence.account.connected, true);
  assert.equal(evidence.account.accountId, 'dedicated-zen-account');
  assert.equal(evidence.account.billingExposure, 'NO_CHARGE_CAPABILITY');
  assert.equal(evidence.account.billingEvidenceSource, 'OWNER_ATTESTED_BILLING_PAGE');
  // Declaration-derived flags (owner decision), but never closure: v2.1.4 does not reject paid selection.
  assert.equal(evidence.audit.schemaVerified && evidence.audit.identitiesAvailable && evidence.audit.tokensAndCostsAvailable, true);
  assert.equal(evidence.capabilities.requiredToolsVerified && evidence.capabilities.permissionRepliesVerified, true);
  assert.equal(evidence.closure.verified, false);
  assert.equal(evidence.closure.paidSessionCreationRejected, false);
  assert.equal(evidence.closure.paidSwitchRejected, false);
  // Terms are not observed: coursework would be refused for unknown data handling.
  assert.ok(evidence.account.dataHandling.unknownFields.length > 0);
  assert.equal(evidence.account.dataHandling.retention, null);
});

test('missing-or-stale-or-unverifiable-facts-degrade-never-upgrade', () => {
  const stale = buildLiveEvidence(observations({ attestation: { ...observations().attestation, observedAt: new Date(now - 25 * 3_600_000).toISOString() } }));
  assert.equal(stale.account.billingExposure, 'UNKNOWN');
  const future = buildLiveEvidence(observations({ attestation: { ...observations().attestation, observedAt: new Date(now + 3_600_000).toISOString() } }));
  assert.equal(future.account.billingExposure, 'UNKNOWN');
  assert.equal(buildLiveEvidence(observations({ attestation: { ...observations().attestation, billingExposure: 'EXPOSED' } })).account.billingExposure, 'EXPOSED');
  assert.equal(buildLiveEvidence(observations({ credentialConnected: false })).account.connected, false);
  assert.equal(buildLiveEvidence(observations({ providers: [{ id: 'other' }] })).account.connected, false);
  const unverified = buildLiveEvidence(observations({ sources: undefined }));
  assert.equal(unverified.config.sourcesVerified, false);
  assert.equal(unverified.config.effectivePoliciesVerified, false);
  assert.equal(buildLiveEvidence(observations({ healthy: false })).capabilities.healthy, false);
  assert.equal(buildLiveEvidence(observations({ auditSchema: { identities: true, tokensAndCosts: false } })).audit.tokensAndCostsAvailable, false);
  assert.equal(buildLiveEvidence(observations({ capabilities: { ...observations().capabilities, auditSchemaDeclared: false } as never })).audit.schemaVerified, false);
  const unknownPrice = buildLiveEvidence(observations({ catalog: [{ ...freeModel, cost: [] }] as never }));
  assert.equal(unknownPrice.catalogPriceSourceVerified, false);
  // A configuration that leaves any agent on another model, or enables an integration, is not claimed as pinned/disabled.
  const drifted = JSON.parse(JSON.stringify(configuration));
  drifted.agents.explore.model = 'opencode/another';
  const unpinned = buildLiveEvidence(observations({ configuration: drifted }));
  assert.equal(unpinned.config.unpinnedDelegationDenied, false);
  assert.equal(unpinned.callGraphComplete, false);
  assert.ok(unpinned.routes.some((route) => route.purpose === 'explore' && !route.pinVerified));
  const integrations = JSON.parse(JSON.stringify(configuration));
  integrations.mcp.servers = { tool: { command: 'x' } };
  assert.equal(buildLiveEvidence(observations({ configuration: integrations })).config.integrationsDisabled, false);
});

test('observations-with-bad-shape-are-refused', () => {
  for (const bad of [
    { configuration: { ...configuration, model: 'no-slash-model' } },
    { attestation: { ...observations().attestation, billingExposure: 'FREE_FOREVER' } },
    { attestation: { ...observations().attestation, accountLabel: '' } },
    { attestation: { ...observations().attestation, termsUrl: 'http://insecure.example' } },
    { attestation: { ...observations().attestation, observedAt: 'yesterday' } },
    { catalog: [] },
  ])
    assert.throws(() => buildLiveEvidence(observations(bad as never)), /LIVE_EVIDENCE_INVALID/);
});

test('synthetic-executable-can-never-pass-the-live-gate', () => {
  const evidence = buildLiveEvidence(observations());
  const result = checkRoute({
    providerId: 'opencode',
    modelId: 'free-model',
    material: 'SYNTHETIC_PUBLIC',
    documentScope: {} as never,
    requiredInput: ['text'],
    requiredContext: 1000,
    evidence,
  });
  assert.equal(result.status, 'BLOCKED');
  assert.equal((result as { reason: string }).reason, 'UNVERIFIED_EXECUTABLE');
});
