import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildInferencePost, runPrompt } from '../../apps/agent/src/workers/opencode/inference.ts';
import type { InferenceTransport } from '../../apps/agent/src/workers/opencode/inference.ts';

// Protocol-level proof against a MOCK transport that follows the pinned v2.1.4 OpenAPI shapes
// (session create, prompt {text}, message list with assistant/idle entries). No inference ran.

const model = { providerID: 'opencode', id: 'free-model' };

interface Script {
  polls: unknown[][];
  posts: { path: string; body: unknown }[];
  gets: string[];
}

function transport(polls: unknown[][], options: { promptStatus?: number } = {}): { t: InferenceTransport; script: Script } {
  const script: Script = { polls, posts: [], gets: [] };
  let poll = 0;
  const t: InferenceTransport = {
    async post(path, body) {
      script.posts.push({ path, body });
      if (path === '/api/session') return { status: 200, json: { data: { id: 'ses_one' } } };
      if (path.endsWith('/prompt')) return { status: options.promptStatus ?? 200, json: { data: {} } };
      return { status: 204, json: null };
    },
    async get(path) {
      script.gets.push(path);
      const data = script.polls[Math.min(poll++, script.polls.length - 1)];
      return { status: 200, json: { data, cursor: { previous: null, next: null } } };
    },
  };
  return { t, script };
}

const user = { id: 'msg_1', type: 'user', text: 'x', time: { created: 1 } };
const assistant = (overrides: Record<string, unknown> = {}) => ({
  id: 'msg_2',
  type: 'assistant',
  agent: 'academic',
  model,
  time: { created: 2, completed: 3 },
  content: [{ type: 'text', text: '## Context\n\nBody.\n' }],
  cost: 0,
  tokens: { input: 10, output: 5, reasoning: 0, cache: { read: 0, write: 0 } },
  finish: 'stop',
  ...overrides,
});
const idle = (outcome = 'succeeded', extra: Record<string, unknown> = {}) => ({ id: 'msg_3', type: 'idle', outcome, time: { created: 4 }, ...extra });

const base = () => ({ model, text: 'Write the section.', pollMs: 1, deadlineMs: 2000, signal: new AbortController().signal, gate: () => undefined });

test('prompt-runs-on-the-route-model-and-audits-every-message', async () => {
  const { t, script } = transport([[user], [user, assistant(), idle()]]);
  const result = await runPrompt(t, base());
  assert.equal(result.text, '## Context\n\nBody.\n');
  assert.equal(result.sessionId, 'ses_one');
  // Exactly: create session with the route model, one prompt carrying only text.
  assert.equal(script.posts[0].path, '/api/session');
  assert.deepEqual(JSON.parse(script.posts[0].body as string), { title: 'Academic Agent section', agent: 'academic', model });
  assert.equal(script.posts[1].path, '/api/session/ses_one/prompt');
  assert.deepEqual(JSON.parse(script.posts[1].body as string), { text: 'Write the section.' });
  assert.equal(script.posts.length, 2);
  // Every message is audited with model, cost and tokens; nothing is guessed.
  const audited = result.audit.find((entry) => entry.type === 'assistant')!;
  assert.deepEqual(audited.model, model);
  assert.equal(audited.cost, 0);
  assert.equal(audited.tokens?.output, 5);
  assert.equal(result.audit.find((entry) => entry.type === 'idle')?.outcome, 'succeeded');
});

test('paid-cost-foreign-model-and-tool-calls-abort-and-interrupt', async () => {
  for (const [name, message, code] of [
    ['paid', assistant({ cost: 0.0004 }), /PAID_COST_OBSERVED/],
    ['foreign model', assistant({ model: { providerID: 'opencode', id: 'a-paid-model' } }), /MODEL_MISMATCH/],
    ['tool call', assistant({ content: [{ type: 'tool', name: 'read' }] }), /TOOL_CALL_OBSERVED/],
  ] as const) {
    const { t, script } = transport([[user, message]]);
    await assert.rejects(runPrompt(t, base()), code, name);
    assert.ok(script.posts.some((post) => post.path === '/api/session/ses_one/interrupt'), name + ' interrupts');
  }
});

test('gate-is-checked-before-the-session-and-before-the-prompt', async () => {
  let calls = 0;
  const first = transport([[user, assistant(), idle()]]);
  await assert.rejects(runPrompt(first.t, { ...base(), gate: () => { throw new Error('ROUTE_NOT_CURRENT'); } }), /ROUTE_NOT_CURRENT/);
  assert.equal(first.script.posts.length, 0);
  assert.equal(first.script.gets.length, 0);
  const second = transport([[user, assistant(), idle()]]);
  await assert.rejects(runPrompt(second.t, { ...base(), gate: () => { if (++calls === 2) throw new Error('ROUTE_NOT_CURRENT'); } }), /ROUTE_NOT_CURRENT/);
  // The session may exist, but no prompt (no inference) was ever sent.
  assert.equal(second.script.posts.some((post) => post.path.endsWith('/prompt')), false);
});

test('failed-outcome-timeout-and-abort-are-typed-and-interrupt-the-session', async () => {
  const failed = transport([[user, assistant({ finish: 'error' }), idle('failed', { error: { type: 'ProviderError', message: 'rate limited', status: 429, retryAfterMs: 1000 } })]]);
  await assert.rejects(runPrompt(failed.t, base()), (error: Error & { code?: string; retryAfterMs?: number }) => error.message === 'WORKER_ERROR' && error.code === 'ProviderError' && error.retryAfterMs === 1000);
  const slow = transport([[user]]);
  await assert.rejects(runPrompt(slow.t, { ...base(), deadlineMs: 50 }), /WORKER_TIMEOUT/);
  assert.ok(slow.script.posts.some((post) => post.path.endsWith('/interrupt')));
  const controller = new AbortController();
  const waiting = transport([[user]]);
  const running = runPrompt(waiting.t, { ...base(), signal: controller.signal });
  setTimeout(() => controller.abort(), 20);
  await assert.rejects(running, /ABORTED/);
  assert.ok(waiting.script.posts.some((post) => post.path.endsWith('/interrupt')));
  // A refused prompt (HTTP 409/400) is an error, not an empty success.
  const refused = transport([[user]], { promptStatus: 409 });
  await assert.rejects(runPrompt(refused.t, base()), /PROMPT_REFUSED/);
});

test('inference-requests-are-a-closed-set', () => {
  assert.deepEqual(buildInferencePost({ kind: 'CREATE_SESSION', model }), {
    path: '/api/session',
    body: JSON.stringify({ title: 'Academic Agent section', agent: 'academic', model }),
  });
  assert.equal(buildInferencePost({ kind: 'PROMPT', sessionID: 'ses_abc', text: 'hello' }).path, '/api/session/ses_abc/prompt');
  for (const bad of [
    { kind: 'PROMPT', sessionID: '../x', text: 'hello' },
    { kind: 'PROMPT', sessionID: 'ses_abc', text: '' },
    { kind: 'PROMPT', sessionID: 'ses_abc', text: 'x'.repeat(1_000_001) },
    { kind: 'PROMPT', sessionID: 'ses_abc', text: 'hi', files: [{ uri: 'file:///C:/secret' }] },
    { kind: 'SHELL', sessionID: 'ses_abc', command: 'calc' },
    { kind: 'CREATE_SESSION', model: { providerID: 'opencode', id: 'm' }, permissions: [{ action: '*', resource: '*', effect: 'allow' }] },
    { kind: 'CREATE_SESSION', model: { providerID: 'bad provider', id: 'm' } },
    { kind: 'INTERRUPT_SESSION', sessionID: 'ses/abc' },
  ])
    assert.throws(() => buildInferencePost(bad as never), /UNSAFE_PROTOCOL_OPERATION/, JSON.stringify(bad).slice(0, 60));
});
