import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packetFixture } from '../fixtures/opencode/candidate-packet.ts';
import { openCodeProvider } from '../../apps/agent/src/workers/opencode/provider.ts';
import { chooseProvider } from '../../apps/agent/src/workers/shared/providers.ts';

test('OpenCode refuses a fixture before dispatch, even through the shared adapter', async (t) => {
  const f = packetFixture('contract-test');
  t.after(f.dispose);
  const provider = openCodeProvider({
    server: {} as never,
    route: f.route,
    current: () => f.request.evidence,
    dispatchRequest: f.request,
    audit: () => assert.fail('no session may start'),
  });
  const result = chooseProvider([provider], [provider.id], {
    role: 'write', context: 20, material: 'SYNTHETIC_PUBLIC',
  });
  assert.equal(result.provider, undefined);
  await assert.rejects(provider.prompt('test', new AbortController().signal), /FIXTURE_ROUTE/);
});
