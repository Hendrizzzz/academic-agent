import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { EventEmitter } from 'node:events';
import { chooseProvider } from '../../apps/agent/src/workers/shared/providers.ts';
import { SUBSCRIPTION_FINDINGS } from '../../apps/agent/src/workers/subscriptions/findings.ts';
import { evaluateCodexStatus, type CodexStatusSnapshot } from '../../apps/agent/src/workers/subscriptions/codex-evidence.ts';
import { codexExecArguments, parseExecEvents } from '../../apps/agent/src/workers/subscriptions/codex-exec.ts';
import { requestCodexStatus, type StatusProcess } from '../../apps/agent/src/workers/subscriptions/codex-status.ts';
import { createCodexSubscriptionProvider } from '../../apps/agent/src/workers/subscriptions/codex-adapter.ts';

const NOW = Date.parse('2026-12-12T08:00:00Z');
const credits = { hasCredits: false, unlimited: false, balance: '0' };
const bucket = {
  limitId: 'codex', limitName: null, normalModelSlug: null,
  primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: null }, secondary: null,
  credits, individualLimit: null, spendControlReached: null, planType: 'plus', rateLimitReachedType: null,
};
function snapshot(change: (s: any) => void = () => {}): CodexStatusSnapshot {
  const s: any = structuredClone({
    version: 'codex-cli 0.177.3', executableHash: 'a'.repeat(64),
    account: { account: { type: 'chatgpt', email: 'private@example.invalid', planType: 'plus', workspaceName: null },
      userId: 'user-private', requiresOpenaiAuth: true },
    rateLimits: { ordinaryUsageAllowed: true, rateLimits: bucket, rateLimitsByLimitId: { codex: bucket },
      rateLimitResetCredits: null, accountId: 'acct-private', rateLimitUpsell: null },
    models: { data: [{ id: 'model-a', model: 'model-a', hidden: false }], nextCursor: null },
  });
  change(s);
  return s;
}
const confirmed = { autoReloadOffConfirmedAt: '2026-12-12T07:00:00Z', personalUseConfirmedAt: '2026-12-12T07:00:00Z' };
const evaluate = (s: CodexStatusSnapshot, confirmations: object = confirmed) =>
  evaluateCodexStatus(s, { model: 'model-a', now: NOW, ttlMs: 60_000, confirmations });

test('only Codex is a candidate; Claude and Gemini subscription routes stay unavailable with dated sources', () => {
  const byService = Object.fromEntries(SUBSCRIPTION_FINDINGS.map(f => [f.service, f]));
  assert.equal(byService.codex.verdict, 'CANDIDATE');
  assert.equal(byService.claude.verdict, 'NOT_PERMITTED');
  assert.equal(byService.gemini.verdict, 'UNSUPPORTED');
  for (const finding of SUBSCRIPTION_FINDINGS) {
    assert.equal(finding.checkedOn, '2026-12-12');
    assert.ok(finding.sources.length > 0 && finding.sources.every(s => s.startsWith('https://')));
  }
});

test('included-only evidence requires a zero-credit personal ChatGPT plan and never exposes account fields', () => {
  const evidence = evaluate(snapshot());
  assert.equal(evidence.status, 'INCLUDED_ONLY');
  const text = JSON.stringify(evidence);
  for (const secret of ['private', 'acct-private', 'user-private']) assert.ok(!text.includes(secret));
  if (evidence.status !== 'INCLUDED_ONLY') return;
  assert.match(evidence.accountDigest, /^[0-9a-f]{64}$/);
  assert.equal(evidence.expiresAt, new Date(NOW + 60_000).toISOString());
});

for (const [name, change, reason, confirmations] of [
  ['unverified-version', (s: any) => { s.version = 'codex-cli 0.178.0'; }, 'VERSION_UNVERIFIED'],
  ['signed-out', (s: any) => { s.account.account = null; }, 'NOT_SIGNED_IN'],
  ['api-key-auth', (s: any) => { s.account.account = { type: 'apiKey' }; }, 'NOT_CHATGPT_AUTH'],
  ['workspace-plan', (s: any) => { s.account.account.planType = 'business'; }, 'PLAN_NOT_VERIFIED'],
  ['plan-mismatch', (s: any) => { s.rateLimits.rateLimits.planType = 'pro'; }, 'PLAN_NOT_VERIFIED'],
  ['unbound-account', (s: any) => { s.rateLimits.accountId = null; }, 'ACCOUNT_UNBOUND'],
  ['ordinary-usage-unknown', (s: any) => { s.rateLimits.ordinaryUsageAllowed = null; }, 'ORDINARY_USAGE_UNAVAILABLE'],
  ['limit-reached', (s: any) => { s.rateLimits.rateLimitsByLimitId.codex.rateLimitReachedType = 'rate_limit_reached'; }, 'USAGE_LIMIT_REACHED'],
  ['no-window', (s: any) => { s.rateLimits.rateLimits.primary = null; }, 'STATUS_MALFORMED'],
  ['negative-percent', (s: any) => { s.rateLimits.rateLimits.primary.usedPercent = -1; }, 'STATUS_MALFORMED'],
  ['window-exhausted', (s: any) => { s.rateLimits.rateLimits.primary.usedPercent = 100; }, 'USAGE_LIMIT_REACHED'],
  ['credits-unknown', (s: any) => { s.rateLimits.rateLimits.credits = null; }, 'CREDITS_UNKNOWN'],
  ['credits-malformed', (s: any) => { s.rateLimits.rateLimits.credits.balance = 'NaN'; }, 'CREDITS_UNKNOWN'],
  ['credits-balance', (s: any) => { s.rateLimits.rateLimitsByLimitId.codex.credits.balance = '0.01'; }, 'CREDITS_AVAILABLE'],
  ['credits-flag', (s: any) => { s.rateLimits.rateLimits.credits.hasCredits = true; }, 'CREDITS_AVAILABLE'],
  ['credits-unlimited', (s: any) => { s.rateLimits.rateLimits.credits.unlimited = true; }, 'CREDITS_AVAILABLE'],
  ['spend-control', (s: any) => { s.rateLimits.rateLimits.individualLimit = { unit: 'usd', limit: '5', used: '0', remainingPercent: 100, resetsAt: 0 }; }, 'SPEND_CONTROL_PRESENT'],
  ['model-missing', (s: any) => { s.models.data = []; }, 'MODEL_UNAVAILABLE'],
  ['reload-unconfirmed', () => {}, 'RELOAD_UNCONFIRMED', { personalUseConfirmedAt: '2026-12-12T07:00:00Z' }],
  ['personal-use-unconfirmed', () => {}, 'PERMISSION_UNCONFIRMED', { autoReloadOffConfirmedAt: '2026-12-12T07:00:00Z' }],
  ['reload-confirmation-in-future', () => {}, 'RELOAD_UNCONFIRMED', { autoReloadOffConfirmedAt: '2026-12-13T00:00:00Z', personalUseConfirmedAt: '2026-12-12T07:00:00Z' }],
  ['malformed-status', (s: any) => { s.rateLimits = 'garbage'; }, 'STATUS_MALFORMED'],
] as const) {
  test(`fails closed: ${name}`, () => {
    const evidence = evaluate(snapshot(change), confirmations ?? confirmed);
    assert.deepEqual([evidence.status, evidence.status === 'BLOCKED' && evidence.reason], ['BLOCKED', reason]);
  });
}

test('exec arguments are fixed, tool-free, ephemeral and ignore user configuration', () => {
  const args = codexExecArguments('model-a', 'C:\\private\\cwd');
  for (const flag of ['exec', '--json', '--ephemeral', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check'])
    assert.ok(args.includes(flag), flag);
  assert.deepEqual(args.slice(args.indexOf('--sandbox'), args.indexOf('--sandbox') + 2), ['--sandbox', 'read-only']);
  for (const feature of ['shell_tool', 'unified_exec', 'apps', 'plugins', 'browser_use', 'computer_use', 'image_generation', 'hooks', 'multi_agent'])
    assert.ok(args.some((a, i) => a === feature && args[i - 1] === '--disable'), feature);
  assert.ok(args.includes('web_search="disabled"') && args.includes('approval_policy="never"'));
  assert.equal(args.at(-1), '-');
  assert.ok(!args.some(a => /dangerously|full-access|--add-dir|--trust|--cloud|--remote|--oss/.test(a)));
  assert.throws(() => codexExecArguments('--model=x', 'C:\\cwd'), /MODEL_INVALID/);
});

test('exec output accepts one final message and rejects tool use, failures and malformed events', () => {
  const ok = [
    { type: 'thread.started', thread_id: 't' }, { type: 'turn.started' },
    { type: 'item.completed', item: { id: '1', type: 'reasoning', text: 'hidden' } },
    { type: 'item.completed', item: { id: '2', type: 'agent_message', text: 'answer' } },
    { type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } },
  ].map(e => JSON.stringify(e)).join('\n');
  assert.equal(parseExecEvents(ok), 'answer');
  assert.throws(() => parseExecEvents(ok + '\n{"type":"turn.started"}'), /OUTPUT_INVALID/);
  assert.throws(() => parseExecEvents(ok + '\n{"type":"unknown"}'), /OUTPUT_INVALID/);
  assert.throws(() => parseExecEvents(ok.replace('turn.started', 'turn.other')), /OUTPUT_INVALID/);
  for (const tool of ['command_execution', 'file_change', 'mcp_tool_call', 'web_search', 'collab_tool_call'])
    assert.throws(() => parseExecEvents(ok.replace('"reasoning"', `"${tool}"`)), /TOOL_USE_DETECTED/);
  assert.throws(() => parseExecEvents(ok.replace('turn.completed', 'turn.failed')), /TURN_FAILED/);
  assert.throws(() => parseExecEvents(ok + '\n{"type":"error","message":"x"}'), /TURN_FAILED/);
  assert.throws(() => parseExecEvents(ok.replace('"agent_message"', '"reasoning"')), /OUTPUT_INVALID/);
  assert.throws(() => parseExecEvents('not json'), /OUTPUT_INVALID/);
  assert.throws(() => parseExecEvents(ok.replace(/\{"type":"turn\.completed".*$/, '')), /OUTPUT_INVALID/);
});

function fakeServer(replies: Record<string, unknown>) {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const child = Object.assign(new EventEmitter(), { stdin, stdout, killed: false, kill() { (this as any).killed = true; return true; } });
  const seen: any[] = [];
  stdin.on('data', chunk => {
    for (const line of String(chunk).split('\n').filter(Boolean)) {
      const message = JSON.parse(line);
      seen.push(message);
      if (message.id === undefined) continue;
      stdout.write(JSON.stringify({ method: 'thread/started', params: {} }) + '\n');
      stdout.write(JSON.stringify({ id: message.id, result: replies[message.method] ?? {} }) + '\n');
    }
  });
  return { child: child as unknown as StatusProcess, seen };
}

test('status client sends only read requests and never starts a thread or turn', async () => {
  const s = snapshot();
  const { child, seen } = fakeServer({ initialize: { userAgent: 'x' }, 'account/read': s.account,
    'account/rateLimits/read': s.rateLimits, 'model/list': s.models });
  const result = await requestCodexStatus(child, 5000);
  assert.deepEqual(result, { account: s.account, rateLimits: s.rateLimits, models: s.models });
  assert.deepEqual(seen.map(m => m.method),
    ['initialize', 'initialized', 'account/read', 'account/rateLimits/read', 'model/list']);
  assert.equal(seen[2].params.refreshToken, false);
  assert.equal(seen[3].params.supportsLunaReserve, undefined);
  assert.ok((child as any).killed);
});

test('status client fails closed on an error reply or timeout', async () => {
  const { child } = fakeServer({});
  (child as any).stdin.removeAllListeners('data');
  (child as any).stdin.on('data', (chunk: Buffer) => {
    const message = JSON.parse(String(chunk).trim().split('\n')[0]);
    if (message.id !== undefined) (child as any).stdout.write(JSON.stringify({ id: message.id, error: { message: 'no' } }) + '\n');
  });
  await assert.rejects(requestCodexStatus(child, 5000), /STATUS_UNAVAILABLE/);
  const silent = fakeServer({});
  (silent.child as any).stdin.removeAllListeners('data');
  await assert.rejects(requestCodexStatus(silent.child, 20), /STATUS_UNAVAILABLE/);
  assert.ok((silent.child as any).killed);
});

function adapter(statuses: CodexStatusSnapshot[], execute = async () => 'draft') {
  const calls: string[] = [];
  let index = 0;
  const provider = createCodexSubscriptionProvider({
    model: 'model-a', contextBytes: 50_000, now: () => NOW, ttlMs: 60_000,
    confirmations: () => confirmed,
    readStatus: async () => { calls.push('status'); return statuses[Math.min(index++, statuses.length - 1)]; },
    execute: async (text, signal) => { calls.push('exec'); signal.throwIfAborted(); return execute(); },
  });
  return { provider, calls };
}

test('adapter reports included cost only with fresh evidence and blocks real coursework on unknown data terms', async () => {
  const { provider } = adapter([snapshot()]);
  assert.equal(provider.inspect().cost, 'UNKNOWN');
  await provider.refresh();
  const state = provider.inspect();
  assert.deepEqual(state, { connected: true, cost: 'INCLUDED', termsKnown: false, roles: ['write', 'check'], context: 50_000 });
  assert.equal(chooseProvider([provider], [provider.id], { role: 'write', context: 1000, material: 'SYNTHETIC_PUBLIC' }).provider, provider);
  assert.deepEqual(chooseProvider([provider], [provider.id], { role: 'write', context: 1000, material: 'COURSEWORK' }).blocked,
    [{ id: provider.id, reason: 'DATA_TERMS_UNKNOWN' }]);
  const facts = provider.routeFacts();
  assert.equal(facts?.providerId, 'codex');
  assert.equal(facts?.modelId, 'model-a');
  assert.match(facts!.accountId, /^[0-9a-f]{64}$/);
});

test('adapter rechecks status before and after every call', async () => {
  const { provider, calls } = adapter([snapshot()]);
  await provider.refresh();
  assert.equal(await provider.prompt('synthetic', new AbortController().signal), 'draft');
  assert.deepEqual(calls, ['status', 'status', 'exec', 'status']);
  assert.deepEqual(provider.audit().map(a => [a.phase, a.outcome]),
    [['refresh', 'INCLUDED_ONLY'], ['before', 'INCLUDED_ONLY'], ['after', 'INCLUDED_ONLY']]);
  assert.ok(!JSON.stringify(provider.audit()).includes('synthetic'));
});

test('adapter never executes without fresh included-only evidence', async () => {
  const blocked = adapter([snapshot(), snapshot(s => { s.rateLimits.rateLimits.credits.balance = '5'; })]);
  await blocked.provider.refresh();
  await assert.rejects(blocked.provider.prompt('x', new AbortController().signal), /NOT_INCLUDED_ONLY:CREDITS_AVAILABLE/);
  assert.ok(!blocked.calls.includes('exec'));
  assert.equal(blocked.provider.inspect().cost, 'UNKNOWN');
  const unrefreshed = adapter([snapshot()]);
  await assert.rejects(unrefreshed.provider.prompt('x', new AbortController().signal), /NOT_INCLUDED_ONLY:NO_EVIDENCE/);
});

test('adapter refuses a different account, plan or executable than the one it was bound to', async () => {
  for (const change of [
    (s: any) => { s.rateLimits.accountId = 'other'; },
    (s: any) => { s.executableHash = 'b'.repeat(64); },
    (s: any) => { s.account.account.planType = 'pro'; s.rateLimits.rateLimits.planType = 'pro'; s.rateLimits.rateLimitsByLimitId.codex.planType = 'pro'; },
  ]) {
    const { provider, calls } = adapter([snapshot(), snapshot(change)]);
    await provider.refresh();
    await assert.rejects(provider.prompt('x', new AbortController().signal), /BINDING_CHANGED/);
    assert.ok(!calls.includes('exec'));
  }
});

test('adapter discards output when credits appear after the call and blocks later calls', async () => {
  const { provider } = adapter([snapshot(), snapshot(), snapshot(s => { s.rateLimits.rateLimits.credits.hasCredits = true; })]);
  await provider.refresh();
  await assert.rejects(provider.prompt('x', new AbortController().signal), /POST_CHECK_FAILED:CREDITS_AVAILABLE/);
  assert.equal(provider.inspect().cost, 'UNKNOWN');
});

test('included allowance exhausted by the call discards output and blocks the next call', async () => {
  const { provider } = adapter([snapshot(), snapshot(), snapshot(s => { s.rateLimits.ordinaryUsageAllowed = false; })]);
  await provider.refresh();
  await assert.rejects(provider.prompt('x', new AbortController().signal), /POST_CHECK_FAILED/);
  assert.equal(provider.inspect().cost, 'UNKNOWN');
});

test('adapter serializes calls, honours abort and oversize prompts', async () => {
  const { provider, calls } = adapter([snapshot()]);
  await provider.refresh();
  const aborted = new AbortController();
  aborted.abort();
  await assert.rejects(provider.prompt('x', aborted.signal));
  await assert.rejects(provider.prompt('x'.repeat(50_001), new AbortController().signal), /CONTEXT_TOO_SMALL/);
  assert.ok(!calls.includes('exec'));
  const order: string[] = [];
  const slow = adapter([snapshot()], async () => { order.push('start'); await new Promise(r => setTimeout(r, 10)); order.push('end'); return 'd'; });
  await slow.provider.refresh();
  await Promise.all([slow.provider.prompt('a', new AbortController().signal), slow.provider.prompt('b', new AbortController().signal)]);
  assert.deepEqual(order, ['start', 'end', 'start', 'end']);
});

test('only issued scoped subscription routes can authorize a synthetic report', async () => {
  const { issueSubscriptionRoute, assertSubscriptionRoute } = await import('../../apps/agent/src/workers/subscriptions/route.ts');
  const { issueSyntheticPublicGrant } = await import('../../apps/agent/src/documents/grants.ts');
  const scope = { profileId: 'p', projectId: 'project', requirementRevisionId: 'rev', documentDigest: 'b'.repeat(64) };
  const grant = issueSyntheticPublicGrant({ authority: 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC',
    authorizationId: 'test', scope, expiresAt: new Date(Date.now() + 60000).toISOString() });
  const provider = createCodexSubscriptionProvider({
    model: 'model-a', contextBytes: 40000, confirmations: () => ({
      autoReloadOffConfirmedAt: new Date(0).toISOString(), personalUseConfirmedAt: new Date(0).toISOString(),
    }),
    readStatus: async () => snapshot(), execute: async () => 'test',
  });
  assert.throws(() => issueSubscriptionRoute(provider, scope, grant));
  await provider.refresh();
  assert.throws(() => issueSubscriptionRoute(provider, { ...scope, projectId: 'other' }, grant));
  const route = issueSubscriptionRoute(provider, scope, grant);
  assert.equal(route.material, 'SYNTHETIC_PUBLIC');
  assert.equal(assertSubscriptionRoute(route), route);
  assert.throws(() => assertSubscriptionRoute({ ...route }));
  assert.throws(() => assertSubscriptionRoute({ ...route, material: 'COURSEWORK' }));
});

test('an exhausted status cannot hide paid credits or a changed account after generation', async () => {
  const { provider } = adapter([snapshot(), snapshot(), snapshot(s => {
    s.rateLimits.ordinaryUsageAllowed = false;
    s.rateLimits.rateLimits.credits.hasCredits = true;
  })]);
  await provider.refresh();
  await assert.rejects(provider.prompt('x', new AbortController().signal), /POST_CHECK_FAILED/);
});

test('report gate captures only the fixed synthetic inputs and never starts a turn for status reads', async () => {
  const { bindReport } = await import('../../tools/smoke/subscription-report.ts');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { readPacket } = await import('../../apps/agent/src/documents/broker.ts');
  const dir = mkdtempSync(join(tmpdir(), 'academic-report-'));
  const provider = createCodexSubscriptionProvider({
    model: 'model-a', contextBytes: 100000, confirmations: () => ({
      autoReloadOffConfirmedAt: new Date(0).toISOString(), personalUseConfirmedAt: new Date(0).toISOString(),
    }),
    readStatus: async () => snapshot(), execute: async () => { throw new Error('NO_CALLS'); },
  });
  try {
    assert.throws(() => bindReport(dir, 'work', provider));
    await provider.refresh();
    const result = bindReport(dir, 'work', provider);
    assert.equal(result.packet.source, 'LIVE_METADATA');
    assert.equal(readPacket(result.packet).length, 5);
    assert.equal(result.packet.documents.some(doc => doc.original.path === 'expected-content.md'), false);
    assert.deepEqual(provider.audit().map(row => row.phase), ['refresh']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
