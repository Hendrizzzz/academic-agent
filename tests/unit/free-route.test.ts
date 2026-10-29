import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRoute,
  assertCurrentRoute,
} from '../../apps/agent/src/workers/opencode/eligibility.ts';
import { classifyCost, parseCatalog } from '../../apps/agent/src/workers/opencode/catalog.ts';
import { routeEvidence } from '../fixtures/opencode/route-evidence.ts';

function request(evidence = routeEvidence()) {
  return {
    providerId: 'fixture',
    modelId: 'free',
    material: 'COURSEWORK' as const,
    requiredInput: ['text'],
    requiredContext: 2000,
    evidence,
  };
}

test('complete-synthetic-evidence-qualifies-without-executing-a-model', () => {
  const input = request();
  const result = checkRoute(input);
  assert.equal(result.status, 'ELIGIBLE');
  if (result.status === 'ELIGIBLE') {
    assert.equal(result.source, 'SANITIZED_FIXTURE');
    assert.equal(assertCurrentRoute(result, input.evidence), result);
    assert.throws(() => assertCurrentRoute({ ...result }, input.evidence), /UNTRUSTED_ROUTE/);
  }
});

test('tier-two-charge-rejected', () => {
  const input = request();
  input.evidence.catalog[0].cost.push({
    tier: { type: 'context', size: 200000 },
    input: 0,
    output: 1,
    cache: { read: 0, write: 0 },
  });
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'PAID' });
});

test('mixed-provider-not-model-boundary', () => {
  const input = request();
  input.evidence.account.billingExposure = 'EXPOSED';
  input.evidence.catalog.push({
    ...input.evidence.catalog[0],
    id: 'paid',
    cost: [{ input: 1, output: 1, cache: { read: 0, write: 0 } }],
  });
  input.evidence.closure.verified = false;
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'MIXED_PROVIDER_NOT_CONFINED' });
});

test('unpinnable-hidden-route-blocked', () => {
  const input = request();
  input.evidence.routes.find((route) => route.purpose === 'title')!.pinVerified = false;
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'UNVERIFIED_CALL_GRAPH' });
});

test('unknown-data-terms-denied', () => {
  const input = request();
  input.evidence.account.dataHandling.unknownFields = ['training'];
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'DATA_TERMS_UNKNOWN' });
});

test('default-outside-free-set-blocked', () => {
  const input = request();
  input.evidence.config.defaultModel = 'fixture/paid';
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'DEFAULT_OUTSIDE_FREE_SET' });
});

test('unclassified-config-key-blocked', () => {
  const input = request();
  input.evidence.config.schemaKeys = ['new_background_inference'];
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'UNVERIFIED_CONFIG' });
});

test('exposed-account-first-run-blocked', () => {
  const input = request();
  input.evidence.account.billingExposure = 'UNKNOWN';
  input.evidence.closure.verified = false;
  assert.deepEqual(checkRoute(input), {
    status: 'BLOCKED',
    reason: 'FIRST_RUN_NOT_PREVENTATIVELY_SAFE',
  });
});

test('paid-helper-prevents-dispatch-even-with-free-primary', () => {
  const input = request();
  input.evidence.catalog.push({
    ...input.evidence.catalog[0],
    id: 'paid-helper',
    cost: [{ input: 1, output: 1, cache: { read: 0, write: 0 } }],
  });
  input.evidence.routes.find((route) => route.purpose === 'summary')!.modelId = 'paid-helper';
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'PAID_HELPER' });
});

test('cache-charges-and-unknown-charge-dimensions-fail-closed', () => {
  assert.equal(classifyCost([{ input: 0, output: 0, cache: { read: 0.1, write: 0 } }]), 'PAID');
  assert.equal(
    classifyCost([{ input: 0, output: 0, cache: { read: 0, write: 0 }, request: 0 }]),
    'UNKNOWN_COST',
  );
  assert.equal(classifyCost([{ input: 0, output: 0, cache: { read: 0 } }]), 'UNKNOWN_COST');
  assert.equal(
    classifyCost([{ input: -1, output: 0, cache: { read: 0, write: 0 } }]),
    'UNKNOWN_COST',
  );
  assert.equal(classifyCost([]), 'UNKNOWN_COST');
});

test('disconnected-provider-and-unavailable-model-wait-without-fallback', () => {
  const input = request();
  input.evidence.account.connected = false;
  assert.deepEqual(checkRoute(input), {
    status: 'WAITING_MODEL',
    reason: 'PROVIDER_NOT_CONNECTED',
  });
  input.evidence.account.connected = true;
  input.evidence.catalog[0].enabled = false;
  assert.deepEqual(checkRoute(input), { status: 'WAITING_MODEL', reason: 'MODEL_UNAVAILABLE' });
});

test('configuration-drift-and-expired-evidence-cannot-dispatch', () => {
  const input = request();
  const route = checkRoute(input);
  assert.equal(route.status, 'ELIGIBLE');
  input.evidence.config.digest = 'f'.repeat(64);
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'UNVERIFIED_CONFIG' });
  if (route.status === 'ELIGIBLE')
    assert.throws(() => assertCurrentRoute(route, input.evidence), /ROUTE_DRIFT/);
  input.evidence.expiresAt = new Date(Date.now() - 1).toISOString();
  assert.deepEqual(checkRoute(input), { status: 'WAITING_MODEL', reason: 'STALE_EVIDENCE' });
});

test('missing-maintenance-audit-or-web-boundary-blocks', () => {
  const input = request();
  input.evidence.audit.identitiesAvailable = false;
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'UNVERIFIED_AUDIT' });
  input.evidence.audit.identitiesAvailable = true;
  input.evidence.config.integrationsDisabled = false;
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'UNVERIFIED_CONFIG' });
});

test('catalog-envelopes-are-validated-and-duplicate-identities-rejected', () => {
  const models = request().evidence.catalog;
  assert.equal(parseCatalog({ location: { directory: 'synthetic' }, data: models }).length, 1);
  assert.throws(() => parseCatalog({ data: [...models, ...models] }), /INVALID_CATALOG/);
  assert.throws(() => parseCatalog({ data: { enabled: true } }), /INVALID_CATALOG/);
});
