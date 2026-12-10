import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commandPreset, customCommand, customHttp } from '../../apps/agent/src/providers/adapters.ts';
import type { AdapterContext, ProviderAdapter } from '../../apps/agent/src/providers/adapters.ts';
import { testConnection } from '../../apps/agent/src/providers/registry.ts';
import { lastCheck } from '../../apps/agent/src/providers/settings.ts';
import { fixtureProfile } from '../fixtures/providers/fake.ts';

// Every adapter against SIMULATED programs and a SIMULATED local web service. No real AI tool runs.

const fakeScript = fileURLToPath(new URL('../fixtures/providers/fake-cli.mjs', import.meta.url));

// An npm-style .cmd launcher next to a node_modules folder holding the fake, as npm installs CLIs.
function install(bin: string, name: string): { executable: string; folder: string } {
  const folder = join(bin, 'node_modules', `fake-${name}`);
  mkdirSync(folder, { recursive: true });
  copyFileSync(fakeScript, join(folder, 'cli.mjs'));
  const executable = join(bin, `${name}.cmd`);
  writeFileSync(executable, `@ECHO off\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\fake-${name}\\cli.mjs" %*\r\n`);
  return { executable, folder };
}

async function setup() {
  const profile = await fixtureProfile();
  const bin = mkdtempSync(join(tmpdir(), 'academic-fake-bin-'));
  const environment = {
    PATH: [bin, dirname(process.execPath)].join(';'),
    SystemRoot: process.env.SystemRoot ?? 'C:\\Windows',
    ANTHROPIC_API_KEY: 'must-not-leak',
    OPENAI_API_KEY: 'must-not-leak',
    GEMINI_API_KEY: 'must-not-leak',
    NODE_OPTIONS: '--max-old-space-size=64',
  };
  const context: AdapterContext = { workRoot: join(profile.root, 'worker-scratch'), lastCheck: (id) => lastCheck(profile.store, id), environment };
  return {
    profile,
    bin,
    context,
    dispose() {
      profile.dispose();
      rmSync(bin, { recursive: true, force: true });
    },
  };
}

const send = (adapter: ProviderAdapter, text = 'Reply READY') => adapter.send(text, AbortSignal.timeout(30_000));
const failsWith = async (promise: Promise<unknown>, code: string) => assert.rejects(promise, (error: Error) => error.message === code);

for (const name of ['gemini', 'claude', 'codex']) {
  test(`${name}-preset-follows-the-contract`, async () => {
    const s = await setup();
    try {
      const adapter = commandPreset(name, s.context)!;
      // Not installed: unavailable with an explanation, never an error.
      let status = await adapter.refresh();
      assert.equal(status.available, false);
      assert.match(status.reason!, /not installed/);
      const fake = install(s.bin, name);
      status = await adapter.refresh();
      assert.equal(status.available, true);
      assert.equal(status.version, '1.2.3');
      // Found but never tested: not used yet.
      assert.equal(status.connection, 'NOT_TESTED');
      assert.equal((await testConnection(s.profile.store, adapter)).connection, 'CONNECTED');
      const answer = (await send(adapter, 'x'.repeat(50_000))).text;
      assert.match(answer, /^READY\|/);
      // The prompt travels on standard input, in full; no billing or developer variable reaches the tool.
      assert.match(answer, /\|stdin=50000$/);
      assert.match(answer, /\|leaked=\|/);
      assert.ok(answer.includes(`cwd=${join(s.context.workRoot, name)}`));
      if (name === 'claude') assert.match(answer, /--safe-mode --tools {2}--strict-mcp-config/);
      if (name === 'codex') assert.match(answer, /--sandbox read-only/);
      writeFileSync(join(fake.folder, 'mode.txt'), 'signedout');
      await failsWith(send(adapter), 'PROVIDER_NOT_SIGNED_IN');
      assert.equal((await testConnection(s.profile.store, adapter)).connection, 'NOT_SIGNED_IN');
      writeFileSync(join(fake.folder, 'mode.txt'), 'limit');
      await failsWith(send(adapter), 'PROVIDER_LIMIT_REACHED');
      writeFileSync(join(fake.folder, 'mode.txt'), 'garbage');
      await failsWith(send(adapter), 'TOOL_OUTPUT_UNRECOGNIZED');
      // An update must be tested again before use.
      writeFileSync(join(fake.folder, 'mode.txt'), 'ok');
      await testConnection(s.profile.store, adapter);
      writeFileSync(join(fake.folder, 'version.txt'), '2.0.0');
      status = await adapter.refresh();
      assert.equal(status.connection, 'NOT_TESTED');
      assert.match(status.reason!, /updated/);
    } finally {
      s.dispose();
    }
  });
}

test('cancel-stops-the-tool', async () => {
  const s = await setup();
  try {
    const fake = install(s.bin, 'codex');
    writeFileSync(join(fake.folder, 'mode.txt'), 'hang');
    const adapter = commandPreset('codex', s.context)!;
    await adapter.refresh();
    const controller = new AbortController();
    const started = Date.now();
    setTimeout(() => controller.abort(), 300);
    await failsWith(adapter.send('x', controller.signal), 'WORKER_CANCELLED');
    assert.ok(Date.now() - started < 10_000);
  } finally {
    s.dispose();
  }
});

test('other-ai-command-follows-the-contract', async () => {
  const s = await setup();
  try {
    const fake = install(s.bin, 'mytool');
    const adapter = customCommand(
      { id: 'mytool', label: 'My tool', kind: 'command', executable: fake.executable, args: ['--quiet'], contextTokens: 32_000, cost: 'FREE', terms: null },
      s.context,
    );
    const status = await adapter.refresh();
    assert.equal(status.available, true);
    // No terms entered: the status says so (the route gate then keeps real coursework away).
    assert.equal(status.dataTerms, null);
    assert.match((await send(adapter)).text, /^READY\|args=--quiet\|leaked=\|/);
    writeFileSync(join(fake.folder, 'mode.txt'), 'signedout');
    await failsWith(send(adapter), 'PROVIDER_NOT_SIGNED_IN');
    // A shim pointing outside its own folder, or anything but .exe/.cmd, is refused.
    writeFileSync(fake.executable, `"%dp0%\\..\\elsewhere\\cli.mjs" %*\r\n`);
    await failsWith(send(adapter), 'COMMAND_NOT_ALLOWED');
  } finally {
    s.dispose();
  }
});

test('other-ai-http-follows-the-contract', async () => {
  const s = await setup();
  let mode = 'ok';
  const seen: { auth?: string; body?: any }[] = [];
  const server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => {
      seen.push({ auth: request.headers.authorization, body: raw ? JSON.parse(raw) : undefined });
      const reply = (status: number, body: unknown) => {
        response.writeHead(status, { 'content-type': 'application/json' });
        response.end(JSON.stringify(body));
      };
      if (mode === 'denied') return reply(401, { error: 'bad key' });
      if (mode === 'limit' && request.url!.endsWith('/chat/completions')) return reply(429, { error: 'slow down' });
      if (request.url === '/v1/models') return reply(200, { data: [{ id: 'local-model' }] });
      if (request.url === '/v1/chat/completions')
        return reply(200, { choices: [{ message: { content: 'READY' } }], usage: { prompt_tokens: 12, completion_tokens: 3 } });
      reply(404, {});
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = (server.address() as AddressInfo).port;
    const adapter = customHttp(
      { id: 'local', label: 'Local model', kind: 'http', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'local-model', contextTokens: 32_000, cost: 'FREE', terms: null, apiKeyRef: 'ref-1' },
      { ...s.context, readApiKey: (ref) => (ref === 'ref-1' ? 'sk-test-only' : undefined) },
    );
    let status = await adapter.refresh();
    assert.equal(status.available, true);
    assert.equal(status.connection, 'NOT_TESTED');
    // A server on this computer keeps work on this computer.
    assert.equal(status.dataTerms?.training, 'none');
    assert.equal((await testConnection(s.profile.store, adapter)).connection, 'CONNECTED');
    const result = await send(adapter);
    assert.deepEqual(result, { text: 'READY', usage: { inputTokens: 12, outputTokens: 3 } });
    assert.equal(seen.at(-1)!.auth, 'Bearer sk-test-only');
    assert.equal(seen.at(-1)!.body.model, 'local-model');
    mode = 'limit';
    await failsWith(send(adapter), 'PROVIDER_LIMIT_REACHED');
    mode = 'denied';
    await failsWith(send(adapter), 'PROVIDER_NOT_SIGNED_IN');
    assert.equal((await adapter.refresh()).connection, 'NOT_SIGNED_IN');
    // A model the service does not offer is unavailable, not guessed.
    mode = 'ok';
    const wrong = customHttp(
      { id: 'other', label: 'Other', kind: 'http', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'missing', contextTokens: 32_000, cost: 'FREE', terms: null, apiKeyRef: null },
      s.context,
    );
    status = await wrong.refresh();
    assert.equal(status.available, false);
    assert.match(status.reason!, /does not offer/);
  } finally {
    server.close();
    s.dispose();
  }
});
