import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRoute,
  assertCurrentRoute,
} from '../../apps/agent/src/workers/opencode/eligibility.ts';
import { classifyCost, parseCatalog } from '../../apps/agent/src/workers/opencode/catalog.ts';
import { routeEvidence } from '../fixtures/opencode/route-evidence.ts';
import { issueSyntheticPublicGrant } from '../../apps/agent/src/documents/grants.ts';

function request(evidence = routeEvidence()) {
  return {
    providerId: 'fixture',
    modelId: 'free',
    material: 'COURSEWORK' as const,
    requiredInput: ['text'],
    requiredContext: 2000,
    documentScope: {
      profileId: 'fixture-profile',
      projectId: 'fixture-project',
      requirementRevisionId: 'fixture-revision',
      documentDigest: 'f'.repeat(64),
    },
    evidence,
  };
}

test('complete-synthetic-evidence-qualifies-without-executing-a-model', () => {
  const input = request();
  const result = checkRoute(input);
  assert.equal(result.status, 'ELIGIBLE');
  if (result.status === 'ELIGIBLE') {
    assert.equal(result.source, 'SANITIZED_FIXTURE');
    assert.equal(assertCurrentRoute(result, input.evidence, input, 'SANITIZED_FIXTURE'), result);
    assert.throws(
      () => assertCurrentRoute({ ...result }, input.evidence, input, 'SANITIZED_FIXTURE'),
      /UNTRUSTED_ROUTE/,
    );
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
    assert.throws(
      () => assertCurrentRoute(route, input.evidence, input, 'SANITIZED_FIXTURE'),
      /ROUTE_DRIFT/,
    );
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

test('disabled-paid-maintenance-route-is-not-an-unreachability-proof', () => {
  const input = request();
  input.evidence.catalog.push({
    ...input.evidence.catalog[0],
    id: 'paid-helper',
    cost: [{ input: 1, output: 1, cache: { read: 0, write: 0 } }],
  });
  Object.assign(input.evidence.routes.find((route) => route.purpose === 'title')!, {
    disabled: true,
    modelId: 'paid-helper',
  });
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'PAID_HELPER' });
});

test('fixture-evidence-cannot-produce-a-live-dispatch-authorization', () => {
  const input = request();
  const route = checkRoute(input);
  assert.equal(route.status, 'ELIGIBLE');
  if (route.status === 'ELIGIBLE')
    assert.throws(() => assertCurrentRoute(route, input.evidence), /FIXTURE_ROUTE/);
});

test('stale-account-and-stale-or-unknown-terms-do-not-inherit-outer-freshness', () => {
  const input = request();
  input.evidence.account.checkedAt = '1970-01-01T00:00:00.000Z';
  assert.deepEqual(checkRoute(input), {
    status: 'WAITING_MODEL',
    reason: 'STALE_ACCOUNT_EVIDENCE',
  });
  input.evidence.account.checkedAt = input.evidence.checkedAt;
  input.evidence.account.dataHandling.checkedAt = '1970-01-01T00:00:00.000Z';
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'STALE_DATA_TERMS' });
  input.evidence.account.dataHandling.checkedAt = input.evidence.checkedAt;
  Object.assign(input.evidence.account.dataHandling, { training: 'unknown' });
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'DATA_TERMS_UNKNOWN' });
});

test('live-evidence-cannot-use-a-forged-executable-identity', () => {
  const input = request();
  input.evidence.source = 'LIVE_METADATA';
  Object.assign(input.evidence.executable, {
    sha256: 'b12b0613e9b4a491e5b12d90a5e9bbae6d261fe9688c82bf73125a036963d399',
  });
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'UNVERIFIED_EXECUTABLE' });
});

test('issued-route-cannot-be-reused-for-different-material-modalities-or-budget', () => {
  const input = request();
  const route = checkRoute(input);
  assert.equal(route.status, 'ELIGIBLE');
  if (route.status !== 'ELIGIBLE') return;
  for (const changed of [
    { ...input, material: 'SYNTHETIC_PUBLIC' as const, publicSyntheticGrant: 'not-authority' },
    { ...input, requiredInput: ['image'] },
    { ...input, requiredContext: input.requiredContext + 1 },
  ])
    assert.throws(
      () => assertCurrentRoute(route, input.evidence, changed, 'SANITIZED_FIXTURE'),
      /ROUTE_SCOPE_MISMATCH/,
    );
});

test('a-nonempty-string-is-not-a-public-synthetic-data-grant', () => {
  const input = JSON.parse(
    JSON.stringify({
      ...request(),
      material: 'SYNTHETIC_PUBLIC',
      publicSyntheticGrant: 'not-authority',
    }),
  );
  assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'MATERIAL_NOT_AUTHORIZED' });
});

test('public-grant-does-not-authorize-coursework-or-another-document-scope', () => {
  const base = request();
  base.evidence.account.dataHandling.unknownFields = ['training'];
  const grant = issueSyntheticPublicGrant({
    authority: 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC',
    authorizationId: 'fixture-owner-action',
    scope: base.documentScope,
    expiresAt: base.evidence.expiresAt,
  });
  const input = { ...base, material: 'SYNTHETIC_PUBLIC' as const, publicSyntheticGrant: grant };
  const route = checkRoute(input);
  assert.equal(route.status, 'ELIGIBLE');
  if (route.status !== 'ELIGIBLE') return;
  assert.equal(assertCurrentRoute(route, input.evidence, input, 'SANITIZED_FIXTURE'), route);
  assert.ok(Object.isFrozen(route.documentScope));
  assert.ok(Object.isFrozen(route.requiredInput));
  assert.throws(
    () =>
      assertCurrentRoute(
        route,
        input.evidence,
        { ...input, material: 'COURSEWORK' },
        'SANITIZED_FIXTURE',
      ),
    /ROUTE_SCOPE_MISMATCH/,
  );
  assert.throws(
    () =>
      assertCurrentRoute(
        route,
        input.evidence,
        { ...input, documentScope: { ...input.documentScope, projectId: 'another-project' } },
        'SANITIZED_FIXTURE',
      ),
    /ROUTE_SCOPE_MISMATCH/,
  );
});

test('non-json-evidence-values-are-not-collapsed-into-a-valid-digest', () => {
  for (const malformed of [undefined, new Date(), () => true, Number.NaN]) {
    const input = request();
    Object.assign(input.evidence, { malformed });
    assert.deepEqual(checkRoute(input), { status: 'BLOCKED', reason: 'INVALID_ROUTE_EVIDENCE' });
  }
});

test('future-outer-proof-is-not-a-valid-lease', (t) => {
  const time = Date.now();
  t.mock.method(Date, 'now', () => time);
  const input = request();
  input.evidence.checkedAt = new Date(Date.now() + 500).toISOString();
  assert.deepEqual(checkRoute(input), { status: 'WAITING_MODEL', reason: 'STALE_EVIDENCE' });
});
