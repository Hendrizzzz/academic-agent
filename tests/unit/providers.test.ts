import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateProvider } from '../../apps/agent/src/providers/route.ts';
import type { RouteFacts } from '../../apps/agent/src/providers/route.ts';
import { workerEnvironment } from '../../apps/agent/src/providers/command.ts';
import { DEFAULT_SETTINGS, validateSettings } from '../../apps/agent/src/providers/settings.ts';
import { providerOrder } from '../../apps/agent/src/engine/jobs.ts';
import type { ProviderSettings, ProviderStatus } from '../../apps/agent/src/providers/types.ts';

const status = (extra: Partial<ProviderStatus> = {}): ProviderStatus => ({
  providerId: 'claude',
  label: 'Claude Code',
  kind: 'command',
  available: true,
  connection: 'CONNECTED',
  version: '1.0.0',
  cost: 'SUBSCRIPTION',
  dataTerms: { retention: 'retained', training: 'opt-in', summary: 'x', sourceUrl: 'https://example.invalid', checkedAt: '2026-12-11' },
  contextTokens: 200_000,
  reason: null,
  ...extra,
});
const settings = (extra: Partial<ProviderSettings> = {}): ProviderSettings => ({ order: ['claude'], roles: { writing: null, checking: null }, payPerUse: {}, custom: [], ...extra });
const gate = (facts: Partial<RouteFacts>, material: 'COURSEWORK' | 'SYNTHETIC_PUBLIC' = 'COURSEWORK', requiredContext = 10_000) =>
  gateProvider({ status: status(), settings: settings(), spentMicroUsd: 0, ...facts }, { providerId: 'claude', material, requiredContext })?.reason;

test('nothing-enabled-by-default', () => {
  assert.deepEqual(DEFAULT_SETTINGS.order, []);
  assert.deepEqual(validateSettings(structuredClone(DEFAULT_SETTINGS)).order, []);
});

test('single-provider-covers-all-roles', () => {
  const one = settings();
  assert.deepEqual(providerOrder(one, 'writing'), ['claude']);
  assert.deepEqual(providerOrder(one, 'checking'), ['claude']);
  assert.equal(gate({ settings: one }), undefined);
});

test('disabled-provider-never-called', () => {
  assert.equal(gate({ settings: settings({ order: [] }) }), 'PROVIDER_DISABLED');
  assert.equal(gate({ settings: settings({ order: ['codex'] }) }), 'PROVIDER_DISABLED');
});

test('unknown-cost-blocked', () => {
  assert.equal(gate({ status: status({ cost: 'UNKNOWN' }) }), 'UNKNOWN_COST');
});

test('paid-off-by-default', () => {
  const paid = status({ cost: 'PAY_PER_USE' });
  assert.equal(gate({ status: paid }), 'PAID_NOT_ENABLED');
  const allowed = settings({ payPerUse: { claude: { limitMicroUsd: 2_000_000, inputMicroUsdPerMillionTokens: 3_000_000, outputMicroUsdPerMillionTokens: 15_000_000 } } });
  assert.equal(gate({ status: paid, settings: allowed }), undefined);
  // the limit is reached: waits, never spends past it
  assert.equal(gate({ status: paid, settings: allowed, spentMicroUsd: 2_000_000 }), 'SPENDING_LIMIT_REACHED');
});

test('coursework-needs-known-data-terms', () => {
  assert.equal(gate({ status: status({ dataTerms: null }) }), 'DATA_TERMS_UNKNOWN');
  assert.equal(gate({ status: status({ dataTerms: null }) }, 'SYNTHETIC_PUBLIC'), undefined);
});

test('signed-out-or-untested-waits', () => {
  assert.equal(gate({ status: status({ connection: 'NOT_SIGNED_IN' }) }), 'PROVIDER_NOT_SIGNED_IN');
  assert.equal(gate({ status: status({ connection: 'LIMIT_REACHED' }) }), 'PROVIDER_LIMIT_REACHED');
  assert.equal(gate({ status: status({ connection: 'NOT_TESTED' }) }), 'CONNECTION_NOT_TESTED');
  assert.equal(gate({ status: status({ available: false }) }), 'PROVIDER_UNAVAILABLE');
});

test('context-too-small-refused-not-cut', () => {
  assert.equal(gate({ status: status({ contextTokens: 1000 }) }, 'COURSEWORK', 10_000), 'CONTEXT_TOO_SMALL');
});

test('fallback-follows-user-order', () => {
  const order = settings({ order: ['gemini', 'claude', 'codex'] });
  assert.deepEqual(providerOrder(order, 'writing'), ['gemini', 'claude', 'codex']);
  // a preferred writer goes first; the rest keep the student's order
  assert.deepEqual(providerOrder({ ...order, roles: { writing: 'codex', checking: null } }, 'writing'), ['codex', 'gemini', 'claude']);
  // a preferred provider that is not enabled is ignored
  assert.deepEqual(providerOrder({ ...order, roles: { writing: 'opencode', checking: null } }, 'writing'), ['gemini', 'claude', 'codex']);
});

test('billing-variables-removed', () => {
  const cleaned = workerEnvironment({
    PATH: 'C:\\Windows',
    ANTHROPIC_API_KEY: 'x',
    CLAUDE_CODE_USE_BEDROCK: '1',
    OPENAI_API_KEY: 'x',
    CODEX_API_KEY: 'x',
    GEMINI_API_KEY: 'x',
    GOOGLE_API_KEY: 'x',
    GOOGLE_CLOUD_PROJECT: 'p',
    AWS_PROFILE: 'p',
    SOME_SERVICE_AUTH_TOKEN: 'x',
    NODE_OPTIONS: '--require evil.js',
    OPENCODE_CONFIG: 'x',
  });
  assert.deepEqual(Object.keys(cleaned).sort(), ['NO_COLOR', 'PATH']);
});

test('settings-reject-unsafe-other-ai', () => {
  const custom = (entry: object) => () => validateSettings({ ...settings(), custom: [entry] });
  const http = { id: 'mine', label: 'Mine', kind: 'http', model: 'm', contextTokens: 8000, cost: 'FREE', terms: null, apiKeyRef: null };
  assert.throws(custom({ ...http, baseUrl: 'http://example.com/v1' }), /INVALID_SETTINGS/);
  assert.throws(custom({ ...http, baseUrl: 'https://user:pw@example.com/v1' }), /INVALID_SETTINGS/);
  assert.doesNotThrow(custom({ ...http, baseUrl: 'http://127.0.0.1:11434/v1' }));
  assert.throws(custom({ ...http, baseUrl: 'https://example.com/v1', cost: 'UNKNOWN' }), /INVALID_SETTINGS/);
  const command = { id: 'cli', label: 'CLI', kind: 'command', args: [], contextTokens: 8000, cost: 'FREE', terms: null };
  assert.throws(custom({ ...command, executable: 'tool.exe' }), /INVALID_SETTINGS/);
  assert.throws(custom({ ...command, executable: 'C:\\tools\\run.ps1' }), /INVALID_SETTINGS/);
});

test('spending-limit-stops-work', () => {
  const paid = status({ cost: 'PAY_PER_USE' });
  const limited = settings({ payPerUse: { claude: { limitMicroUsd: 500_000, inputMicroUsdPerMillionTokens: 1, outputMicroUsdPerMillionTokens: 1 } } });
  assert.equal(gate({ status: paid, settings: limited, spentMicroUsd: 499_999 }), undefined);
  assert.equal(gate({ status: paid, settings: limited, spentMicroUsd: 500_000 }), 'SPENDING_LIMIT_REACHED');
  // A zero limit is the same as never turning pay-per-use on.
  const zero = settings({ payPerUse: { claude: { limitMicroUsd: 0, inputMicroUsdPerMillionTokens: 1, outputMicroUsdPerMillionTokens: 1 } } });
  assert.equal(gate({ status: paid, settings: zero }), 'PAID_NOT_ENABLED');
});
