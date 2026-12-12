import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerEnvironment } from '../../apps/agent/src/workers/shared/environment.ts';
import { chooseProvider, type Provider, type Readiness } from '../../apps/agent/src/workers/shared/providers.ts';

const calls: string[] = [];
test('billing-variables-removed', () => {
  const env = workerEnvironment({
    SystemRoot: 'windows', OPENAI_API_KEY: 'secret', ANTHROPIC_API_KEY: 'secret',
    GEMINI_API_KEY: 'secret', GOOGLE_APPLICATION_CREDENTIALS: 'file',
    UNKNOWN_PROVIDER_TOKEN: 'secret', NODE_OPTIONS: '--require=plugin', PATH: 'untrusted',
  });
  assert.deepEqual(env, { SystemRoot: 'windows' });
});
function adapter(id: string, overrides: Partial<Readiness> = {}): Provider {
  return {
    id,
    inspect() {
      calls.push(id);
      return { connected: true, cost: 'INCLUDED', termsKnown: true, roles: ['write', 'check'],
        context: 1000, ...overrides };
    },
    async prompt() { return 'unused'; },
  };
}
const job = { role: 'write', context: 500, material: 'COURSEWORK' } as const;
test('single-provider-covers-all-roles', () => {
  for (const role of ['write','check'] as const)
    assert.equal(chooseProvider([adapter('a')], ['a'], { ...job, role }).provider?.id, 'a');
});
test('disabled-provider-never-called', () => {
  calls.length = 0;
  chooseProvider([adapter('disabled'), adapter('on')], ['on'], job);
  assert.deepEqual(calls, ['on']);
});
test('fallback-follows-user-order', () => {
  const providers = [adapter('a'), adapter('b', { connected: false }), adapter('c')];
  assert.equal(chooseProvider(providers, ['b','c','a'], job).provider?.id, 'c');
});
for (const [name, status, reason] of [
  ['unknown-cost-blocked', { cost: 'UNKNOWN' }, 'COST_UNKNOWN'],
  ['paid-off-by-default', { cost: 'METERED' }, 'PAID_DISABLED'],
  ['unknown-terms-block-coursework', { termsKnown: false }, 'DATA_TERMS_UNKNOWN'],
  ['short-context-never-truncates', { context: 499 }, 'CONTEXT_TOO_SMALL'],
  ['invalid-context-blocks', { context: NaN }, 'CONTEXT_TOO_SMALL'],
  ['unsupported-role', { roles: ['check'] }, 'ROLE_UNSUPPORTED'],
] as const) {
  test(name, () => {
    const result = chooseProvider([adapter('a', status)], ['a'], job);
    assert.equal(result.provider, undefined);
    assert.deepEqual(result.blocked, [{ id: 'a', reason }]);
  });
}
