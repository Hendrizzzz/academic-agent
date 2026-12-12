import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSubscription, parseStatus } from '../../apps/desktop/electron/subscription-status.ts';

test('login probes never authorize inference or return private account fields', () => {
  const sample = JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', email: 'private' });
  assert.equal(parseStatus('claude', sample), 'SIGNED_IN');
  assert.equal(parseStatus('claude', '{'), 'UNVERIFIED');
  assert.equal(parseStatus('claude', '{"loggedIn":true,"authMethod":"api_key"}'), 'UNVERIFIED');
  assert.equal(parseStatus('codex', 'Logged in using ChatGPT\n'), 'SIGNED_IN');
  assert.equal(parseStatus('codex', 'Logged in using API key'), 'UNVERIFIED');
  assert.equal(parseStatus('gemini', '1.4.9'), 'INSTALLED');
  assert.equal(parseStatus('gemini', 'anything'), 'UNVERIFIED');
});

test('only fixed subscription probes are reachable from the renderer', async () => {
  for (const name of ['other', 'opencode', '../tool', 'claude --print', 'constructor', '', null, {}])
    await assert.rejects(checkSubscription(name), /INVALID_REQUEST/);
});

test('Codex workspace status explains billing uncertainty without exposing personal fields', async () => {
  const { codexStatus } = await import('../../apps/desktop/electron/subscription-status.ts');
  const status = codexStatus({
    version: 'codex-cli 0.177.3', executableHash: 'a'.repeat(64),
    account: { account: { type: 'chatgpt', email: 'private', planType: 'team' } },
    rateLimits: { accountId: 'private' }, models: { data: [] },
  });
  assert.equal(status, 'PLAN_UNVERIFIED');
});
