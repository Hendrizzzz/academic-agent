import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomBytes, createHash } from 'node:crypto';
import { createConnection, createServer } from 'node:net';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { listenPipe } from '../../apps/agent/src/transport/pipe-server.ts';

interface EndpointRecord { version: number; pid: number; endpoint: string; profileId: string; launchId: string; token: string; expiresAt: string }
const main = process.env.ACADEMIC_AGENT_TEST_STAGE_ROOT
  ? new URL('apps/agent/src/main.ts', new URL('file:///' + process.env.ACADEMIC_AGENT_TEST_STAGE_ROOT.replaceAll('\\', '/') + '/'))
  : new URL('../../apps/agent/src/main.ts', import.meta.url);
const engineNode = process.env.ACADEMIC_AGENT_TEST_STAGE_ROOT
  ? join(process.env.ACADEMIC_AGENT_TEST_STAGE_ROOT, 'runtime', 'node.exe') : process.execPath;
function proof(r: EndpointRecord, role: string, client: string, server: string) {
  return createHmac('sha256', Buffer.from(r.token, 'hex')).update(JSON.stringify(['academic-agent-ipc-v1', role, r.profileId, r.launchId, client, server, r.expiresAt])).digest('hex');
}
async function launch(root: string, preload?: URL) {
  const child = spawn(engineNode, [...(preload ? ['--import', preload.href] : []), fileURLToPath(main), '--profile-root', root], { cwd: tmpdir(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let output = '', errors = '';
  child.stdout.on('data', b => output += String(b));
  child.stderr.on('data', b => errors += String(b));
  const exited = once(child, 'exit');
  const stop = async () => { if (child.exitCode === null && child.signalCode === null) child.kill(); await exited; };
  try {
    for (let i = 0; i < 200; i++) {
      if (output.includes('"ready"')) {
        const record = JSON.parse(readFileSync(join(root, 'endpoint.json'), 'utf8')) as EndpointRecord;
        return { child, exited, crash: stop, output: () => output, record,
          async stop() {
            if (child.exitCode !== null || child.signalCode !== null) return;
            let client: Awaited<ReturnType<typeof authenticate>> | undefined;
            try {
              client = await authenticate(record);
              client.send({ id: 'quit', op: 'engine.stop' });
              await Promise.race([exited, delay(3000, undefined, { ref: false }).then(() => { throw new Error('GRACEFUL_EXIT_TIMEOUT'); })]);
              assert.equal(child.exitCode, 0);
            } finally { client?.socket.destroy(); await stop(); }
          },
        };
      }
      if (child.exitCode !== null) throw new Error(`ENGINE_EXIT_${child.exitCode}: ${errors}`);
      await delay(50);
    }
    throw new Error('ENGINE_START_TIMEOUT: ' + errors);
  } catch (error) { await stop(); throw error; }
}
async function connect(record: EndpointRecord) {
  const socket = createConnection(record.endpoint);
  socket.on('error', () => {});
  await once(socket, 'connect');
  let buffer = '';
  const lines: unknown[] = [];
  socket.on('data', b => {
    buffer += String(b);
    let index: number;
    while ((index = buffer.indexOf('\n')) >= 0) { lines.push(JSON.parse(buffer.slice(0, index))); buffer = buffer.slice(index + 1); }
  });
  return {
    socket,
    send(value: unknown) { socket.write(JSON.stringify(value) + '\n'); },
    async receive() {
      for (let i = 0; i < 100; i++) { if (lines.length) return lines.shift() as Record<string, unknown>; if (socket.destroyed) return undefined; await delay(10); }
      throw new Error('RESPONSE_TIMEOUT');
    },
  };
}
async function authenticate(r: EndpointRecord) {
  const c = await connect(r), clientNonce = randomBytes(32).toString('hex');
  c.send({ type: 'hello', version: 1, profileId: r.profileId, launchId: r.launchId, clientNonce });
  const challenge = await c.receive();
  assert.equal(challenge?.type, 'challenge');
  const serverNonce = String(challenge?.serverNonce);
  assert.equal(challenge?.proof, proof(r, 'server', clientNonce, serverNonce));
  c.send({ type: 'authenticate', proof: proof(r, 'client', clientNonce, serverNonce) });
  assert.equal((await c.receive())?.type, 'authenticated');
  return c;
}
test('second-engine-eaddrinuse-exits', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const first = await launch(root);
  try {
    const before = readFileSync(join(root, 'endpoint.json'), 'utf8');
    await assert.rejects(launch(root), /EADDRINUSE/);
    assert.equal(readFileSync(join(root, 'endpoint.json'), 'utf8'), before);
    const client = await authenticate(first.record);
    try { client.send({ id: 'ping', op: 'ping' }); assert.equal((await client.receive())?.ok, true); }
    finally { client.socket.destroy(); }
  } finally { await first.stop(); rmSync(root, { recursive: true, force: true }); }
});
test('auth-before-any-data', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const engine = await launch(root);
  try {
    for (const value of [{ id: 'q', op: 'work.get', workId: 'private' }, { type: 'hello', version: 1, profileId: 'other-profile', launchId: engine.record.launchId, clientNonce: randomBytes(32).toString('hex') }]) {
      const c = await connect(engine.record);
      try { c.send(value); assert.equal(await c.receive(), undefined); }
      finally { c.socket.destroy(); }
    }
    assert.ok(!engine.output().includes(engine.record.token));
  } finally { await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});
test('wrong-or-stale-token-rejected', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  let engine = await launch(root);
  const stale = engine.record;
  try {
    const bad = await connect(engine.record), nonce = randomBytes(32).toString('hex');
    try {
      bad.send({ type: 'hello', version: 1, profileId: stale.profileId, launchId: stale.launchId, clientNonce: nonce });
      const challenge = await bad.receive();
      bad.send({ type: 'authenticate', proof: proof({ ...stale, token: '00'.repeat(32) }, 'client', nonce, String(challenge?.serverNonce)) });
      assert.equal(await bad.receive(), undefined);
    } finally { bad.socket.destroy(); }
    await engine.stop(); engine = await launch(root);
    assert.notEqual(engine.record.token, stale.token);
    const c = await connect(stale);
    try { c.send({ type: 'hello', version: 1, profileId: stale.profileId, launchId: stale.launchId, clientNonce: randomBytes(32).toString('hex') }); assert.equal(await c.receive(), undefined); }
    finally { c.socket.destroy(); }
    const valid = await authenticate(engine.record); valid.socket.destroy();
  } finally { await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});
test('prebound-pipe-does-not-touch-token-or-database', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const hash = createHash('sha256').update(realpathSync.native(resolve(root)).toLowerCase()).digest('hex');
  const server = createServer(socket => socket.destroy());
  server.listen('\\\\.\\pipe\\academic-agent-' + hash);
  await once(server, 'listening');
  writeFileSync(join(root, 'endpoint.json'), 'sentinel');
  try {
    await assert.rejects(launch(root), /EADDRINUSE/);
    assert.equal(readFileSync(join(root, 'endpoint.json'), 'utf8'), 'sentinel');
    assert.equal(existsSync(join(root, 'engine.sqlite')), false);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); rmSync(root, { recursive: true, force: true }); }
});
test('headless-persist-reopen-and-reject-old-attempt', async t => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  let engine = await launch(root);
  let c = await authenticate(engine.record);
  async function call(op: string, args: Record<string, unknown> = {}) {
    c.send({ id: op, op, ...args });
    const response = await c.receive(); assert.equal(response?.ok, true, JSON.stringify(response)); return response?.result as Record<string, unknown>;
  }
  try {
    await call('project.create', { projectId: 'synthetic-project' });
    await call('revision.create', { projectId: 'synthetic-project', revisionId: 'synthetic-revision' });
    const work = await call('work.enqueue', { projectId: 'synthetic-project', revisionId: 'synthetic-revision' });
    const fence = await call('attempt.claim', { workId: work.id });
    const checkpoint = await call('checkpoint.write', { fence, payload: { nextAction: 'write', completedSteps: ['read'] } });
    c.socket.destroy(); await engine.crash(); engine = await launch(root); c = await authenticate(engine.record);
    const reopened = await call('work.get', { workId: work.id });
    assert.equal(reopened.id, work.id); assert.equal(reopened.requirement_revision_id, 'synthetic-revision');
    assert.equal(reopened.state, 'RETRYING');
    const restored = await call('checkpoint.get', { checkpointId: checkpoint.id });
    assert.deepEqual(restored.data, { nextAction: 'write', completedSteps: ['read'] });
    const duplicate = await call('work.enqueue', { projectId: 'synthetic-project', revisionId: 'synthetic-revision' });
    assert.equal(duplicate.id, work.id);
    const status = await call('ping');
    assert.equal(status.schemaVersion, 7); assert.equal(status.journalMode, 'wal');
    c.send({ id: 'stale', op: 'checkpoint.write', fence, payload: {} });
    assert.equal((await c.receive())?.error, 'STALE_ATTEMPT');
    c.send({ id: 'unknown', op: 'shell', command: 'whoami' });
    assert.equal((await c.receive())?.error, 'INVALID_REQUEST');
    t.diagnostic(JSON.stringify({ database: '%TEMP%\\' + basename(root) + '\\engine.sqlite', schemaVersion: status.schemaVersion, journalMode: status.journalMode, workId: work.id, checkpointId: checkpoint.id, requirementRevisionId: reopened.requirement_revision_id, reopenedState: reopened.state, staleCheckpointRejected: true, cleanup: 'fixture removed after test' }));
  } finally { c.socket.destroy(); await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});
function powershell(script: string, input: string) {
  return spawnSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { input, encoding: 'utf8', windowsHide: true, timeout: 10000 });
}
test('profile-and-token-have-current-user-private-windows-acls', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic ipc '));
  const engine = await launch(root);
  try {
    const check = powershell(`$ErrorActionPreference='Stop'
      $root=[Console]::In.ReadToEnd()
      $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
      $rootAcl=[IO.Directory]::GetAccessControl($root)
      if (-not $rootAcl.AreAccessRulesProtected) { exit 2 }
      foreach ($path in @([IO.Path]::Combine($root,'endpoint.json'),[IO.Path]::Combine($root,'engine.sqlite'))) {
        $acl=[IO.File]::GetAccessControl($path)
        if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid) { exit 3 }
        foreach ($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
          if ($rule.AccessControlType -ne 'Allow' -or $rule.IdentityReference.Value -notin @($sid,'S-1-5-18')) { exit 4 }
        }
      }
      [Console]::Out.Write('PRIVATE_ROOT_TOKEN_DB_VERIFIED')`, root);
    assert.equal(check.status, 0, check.stderr); assert.equal(check.stdout, 'PRIVATE_ROOT_TOKEN_DB_VERIFIED');
  } finally { await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});
test('profile-refuses-preexisting-broad-child-acl', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const initialized = await launch(root); await initialized.stop();
  const databaseBefore = readFileSync(join(root, 'engine.sqlite'));
  writeFileSync(join(root, 'endpoint.json'), 'sentinel');
  try {
    const setup = powershell(`$ErrorActionPreference='Stop'
      $path=[IO.Path]::Combine([Console]::In.ReadToEnd(),'endpoint.json')
      $acl=[IO.File]::GetAccessControl($path)
      $acl.SetAccessRuleProtection($true,$true)
      $everyone=[Security.Principal.SecurityIdentifier]::new('S-1-1-0')
      $rule=[Security.AccessControl.FileSystemAccessRule]::new($everyone,'Read','Allow')
      [void]$acl.AddAccessRule($rule)
      [IO.File]::SetAccessControl($path,$acl)`, root);
    assert.equal(setup.status, 0, setup.stderr);
    await assert.rejects(launch(root), /PROFILE_CHILD_ACL/);
    assert.equal(readFileSync(join(root, 'endpoint.json'), 'utf8'), 'sentinel');
    assert.deepEqual(readFileSync(join(root, 'engine.sqlite')), databaseBefore);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('nonce-reuse-reflection-and-malformed-frames-rejected', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const engine = await launch(root);
  try {
    const nonce = randomBytes(32).toString('hex');
    const hello = { type: 'hello', version: 1, profileId: engine.record.profileId, launchId: engine.record.launchId, clientNonce: nonce };
    const first = await connect(engine.record);
    try { first.send(hello); const challenge = await first.receive(); first.send({ type: 'authenticate', proof: challenge?.proof }); assert.equal(await first.receive(), undefined); }
    finally { first.socket.destroy(); }
    const replay = await connect(engine.record);
    try { replay.send(hello); assert.equal(await replay.receive(), undefined); }
    finally { replay.socket.destroy(); }
    for (const bytes of ['{broken}\n', 'a'.repeat(16385), 'null\n']) {
      const c = await connect(engine.record);
      try { c.socket.write(bytes); assert.equal(await c.receive(), undefined); }
      finally { c.socket.destroy(); }
    }
    const valid = await authenticate(engine.record); valid.socket.destroy();
  } finally { await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});
test('restart-removes-only-stale-endpoint-temporary-tokens', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-token-'));
  let engine = await launch(root);
  try {
    const old = engine.record;
    await engine.stop();
    const temporary = join(root, 'endpoint-' + old.launchId + '.tmp');
    writeFileSync(temporary, JSON.stringify(old));
    writeFileSync(join(root, 'retained-draft.tmp'), 'private draft');
    engine = await launch(root);
    assert.equal(existsSync(temporary), false);
    assert.equal(readFileSync(join(root, 'retained-draft.tmp'), 'utf8'), 'private draft');
    assert.notEqual(engine.record.token, old.token);
  } finally { await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});
test('non-ascii-profile-path-can-start-and-reopen', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ñ-学-'));
  let engine: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    engine = await launch(root); await engine.stop();
    engine = await launch(root);
    const c = await authenticate(engine.record);
    try { c.send({ id: 'ping', op: 'ping' }); assert.equal((await c.receive())?.ok, true); }
    finally { c.socket.destroy(); }
  } finally { await engine?.stop(); rmSync(root, { recursive: true, force: true }); }
});

test('fatal-store-rollback-exits-and-releases-singleton-for-recovery', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-fatal-store-'));
  let engine = await launch(root, new URL('../fixtures/fatal-store-rollback.mjs', import.meta.url));
  let c = await authenticate(engine.record);
  async function call(op: string, args: Record<string, unknown> = {}) {
    c.send({ id: op, op, ...args });
    const response = await c.receive(); assert.equal(response?.ok, true, JSON.stringify(response)); return response?.result as Record<string, unknown>;
  }
  try {
    await call('project.create', { projectId: 'fatal-project' });
    await call('revision.create', { projectId: 'fatal-project', revisionId: 'fatal-revision' });
    const work = await call('work.enqueue', { projectId: 'fatal-project', revisionId: 'fatal-revision' });
    const fence = await call('attempt.claim', { workId: work.id });
    const checkpoint = await call('checkpoint.write', { fence, payload: { nextAction: 'recover storage' } });
    c.send({ id: 'fail', op: 'attempt.claim', workId: 'missing-work' });
    assert.equal((await c.receive())?.error, 'NOT_FOUND');
    await Promise.race([engine.exited, delay(3000, undefined, { ref: false }).then(() => { throw new Error('CLOSED_STORE_STILL_OWNS_SINGLETON'); })]);
    assert.equal(engine.child.exitCode, 1);
    c.socket.destroy(); engine = await launch(root); c = await authenticate(engine.record);
    assert.equal((await call('work.get', { workId: work.id })).state, 'RETRYING');
    assert.deepEqual((await call('checkpoint.get', { checkpointId: checkpoint.id })).data, { nextAction: 'recover storage' });
    c.send({ id: 'stale', op: 'checkpoint.write', fence, payload: {} });
    assert.equal((await c.receive())?.error, 'STALE_ATTEMPT');
  } finally { c.socket.destroy(); await engine.stop().catch(() => engine.crash()); rmSync(root, { recursive: true, force: true }); }
});
test('expired-launch-token-cannot-authenticate', async () => {
  const endpoint = '\\\\.\\pipe\\academic-agent-test-' + randomBytes(16).toString('hex');
  const server = await listenPipe(endpoint);
  let queries = 0;
  const record = { version: 1 as const, endpoint, profileId: 'expired', launchId: 'old', token: randomBytes(32).toString('hex'), issuedAt: '2000-01-01T00:00:00Z', expiresAt: '2000-01-02T00:00:00Z', pid: process.pid };
  server.activate(record, () => { queries++; return {}; });
  const c = await connect(record);
  try {
    c.send({ type: 'hello', version: 1, profileId: record.profileId, launchId: record.launchId, clientNonce: randomBytes(32).toString('hex') });
    assert.equal(await c.receive(), undefined); assert.equal(queries, 0);
  } finally { c.socket.destroy(); await server.close(); }
});

test('preauth-slow-traffic-cannot-extend-handshake-deadline', { timeout: 9000 }, async () => {
  const endpoint = '\\\\.\\pipe\\academic-agent-test-' + randomBytes(16).toString('hex');
  const server = await listenPipe(endpoint);
  const record = { version: 1 as const, endpoint, profileId: 'slow', launchId: 'test', token: randomBytes(32).toString('hex'), issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60000).toISOString(), pid: process.pid };
  let queries = 0;
  server.activate(record, () => { queries++; return {}; });
  const c = await connect(record);
  // Each byte resets the socket inactivity timeout. Authentication still has a
  // fixed total deadline so slow clients cannot occupy every connection slot.
  const traffic = setInterval(() => { if (!c.socket.destroyed) c.socket.write(' '); }, 100);
  try {
    await delay(5600);
    assert.equal(c.socket.destroyed, true);
    assert.equal(queries, 0);
  } finally { clearInterval(traffic); c.socket.destroy(); await server.close(); }
});

test('expired-engine-fences-work-exits-and-releases-singleton-for-relaunch', { timeout: 15000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-expiry-'));
  let engine = await launch(root, new URL('../fixtures/short-endpoint-expiry.mjs', import.meta.url));
  let c = await authenticate(engine.record);
  async function call(op: string, args: Record<string, unknown> = {}) {
    c.send({ id: op, op, ...args });
    const response = await c.receive(); assert.equal(response?.ok, true, JSON.stringify(response)); return response?.result as Record<string, unknown>;
  }
  try {
    await call('project.create', { projectId: 'expiry-project' });
    await call('revision.create', { projectId: 'expiry-project', revisionId: 'expiry-revision' });
    const work = await call('work.enqueue', { projectId: 'expiry-project', revisionId: 'expiry-revision' });
    const fence = await call('attempt.claim', { workId: work.id });
    const checkpoint = await call('checkpoint.write', { fence, payload: { nextAction: 'resume after expiry' } });
    c.socket.destroy();
    await Promise.race([engine.exited, delay(5000, undefined, { ref: false }).then(() => { throw new Error('EXPIRED_ENGINE_STILL_OWNS_SINGLETON'); })]);
    assert.equal(engine.child.exitCode, 0);
    engine = await launch(root); c = await authenticate(engine.record);
    assert.equal((await call('work.get', { workId: work.id })).state, 'RETRYING');
    assert.deepEqual((await call('checkpoint.get', { checkpointId: checkpoint.id })).data, { nextAction: 'resume after expiry' });
    c.send({ id: 'stale', op: 'checkpoint.write', fence, payload: {} });
    assert.equal((await c.receive())?.error, 'STALE_ATTEMPT');
  } finally { c.socket.destroy(); await engine.stop().catch(() => engine.crash()); rmSync(root, { recursive: true, force: true }); }
});

// ---- M1-06: desktop client half of the handshake and renderer-safe queries ----
import { EngineClient, ensureEngine } from '../../apps/desktop/electron/engine-client.ts';

test('main-attaches-to-running-engine', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const engine = await launch(root);
  try {
    const attached = await EngineClient.attach(root);
    assert.equal(attached.pid, engine.record.pid);
    assert.deepEqual(await attached.request({ op: 'ping' }), { schemaVersion: 7, journalMode: 'wal' });
    // ensureEngine reuses the listening engine and never starts a second one.
    const again = await ensureEngine({ node: engineNode, entry: fileURLToPath(main), profileRoot: root });
    assert.equal(again.started, false);
    assert.equal(again.client.pid, engine.record.pid);
    // The engine, not the client, owns the lifecycle: closing the client leaves it running.
    attached.close();
    again.client.close();
    await delay(200);
    assert.equal(engine.child.exitCode, null);
    const reattached = await EngineClient.attach(root);
    assert.deepEqual(await reattached.request({ op: 'today.list' }), { items: [] });
    reattached.close();
  } finally { await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});

test('prebound-pipe-not-trusted', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const hash = createHash('sha256').update(realpathSync.native(resolve(root)).toLowerCase()).digest('hex');
  const endpoint = '\\\\.\\pipe\\academic-agent-' + hash;
  const received: string[] = [];
  // An impostor owns the pipe and a copied endpoint record with a different token.
  const server = createServer(socket => {
    socket.on('data', b => {
      received.push(String(b));
      if (received.length === 1) socket.write(JSON.stringify({ type: 'challenge', serverNonce: 'a'.repeat(64), proof: 'b'.repeat(64) }) + '\n');
    });
    socket.on('error', () => {});
  });
  server.listen(endpoint);
  await once(server, 'listening');
  const record = { version: 1, profileId: 'impostor-profile', launchId: randomBytes(16).toString('hex'), endpoint, token: randomBytes(32).toString('hex'), issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60000).toISOString(), pid: 4242 };
  writeFileSync(join(root, 'endpoint.json'), JSON.stringify(record));
  try {
    await assert.rejects(EngineClient.attach(root, 1500), /SERVER_PROOF_INVALID/);
    // The client proof (derived from the credential) was never sent to the impostor.
    assert.equal(received.length, 1);
    assert.match(received[0], /"hello"/);
    assert.doesNotMatch(received.join(''), /authenticate/);
    // A malformed or expired record is refused before any connection.
    writeFileSync(join(root, 'endpoint.json'), JSON.stringify({ ...record, expiresAt: new Date(Date.now() - 1000).toISOString() }));
    await assert.rejects(EngineClient.attach(root), /ENDPOINT_RECORD_INVALID/);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); rmSync(root, { recursive: true, force: true }); }
});

test('renderer-cannot-open-arbitrary-path', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const engine = await launch(root);
  const client = await EngineClient.attach(root);
  const unknown = '00000000-0000-4000-8000-000000000000';
  try {
    const hostile = ['..\\..\\secret.docx', 'C:\\Windows\\win.ini', '\\\\server\\share\\x', '/etc/passwd', 'file:///C:/x', '../x', unknown + '/../x', 123, null, { path: 'C:\\x' }];
    for (const value of hostile) {
      for (const op of ['artifact.preview', 'artifact.location'])
        await assert.rejects(client.request({ op, artifactId: value, page: 1 }), /INVALID_REQUEST/, op + JSON.stringify(value));
    }
    // Well-formed but unknown identifiers resolve through the store only, so nothing exists to open.
    await assert.rejects(client.request({ op: 'artifact.location', artifactId: unknown }), /NOT_FOUND/);
    await assert.rejects(client.request({ op: 'artifact.preview', artifactId: unknown, page: 1 }), /NOT_FOUND/);
    // Page and command fields are validated too; unknown operations are refused.
    await assert.rejects(client.request({ op: 'artifact.preview', artifactId: unknown, page: '1' }), /INVALID_REQUEST/);
    await assert.rejects(client.request({ op: 'shell.exec', command: 'calc' }), /INVALID_REQUEST/);
    await assert.rejects(client.request({ op: 'work.pause', workId: 'missing' }), /INVALID_REQUEST/);
    assert.deepEqual(await client.request({ op: 'model.access' }), {
      connection: 'UNCONNECTED', freeRoute: 'NOT_VERIFIED', billing: 'UNKNOWN', dataTerms: 'UNKNOWN',
      detail: 'No model provider is connected, so no model work can run. Work waits; nothing is faked.',
    });
  } finally { client.close(); await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});

test('ensure-engine-starts-a-detached-engine-when-none-is-listening', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  let client: EngineClient | undefined;
  try {
    const started = await ensureEngine({ node: engineNode, entry: fileURLToPath(main), profileRoot: root });
    client = started.client;
    assert.equal(started.started, true);
    assert.deepEqual(await client.request({ op: 'ping' }), { schemaVersion: 7, journalMode: 'wal' });
    // It is a separate process that outlives this client.
    assert.notEqual(client.pid, process.pid);
    const pid = client.pid;
    client.close();
    await delay(300);
    assert.doesNotThrow(() => process.kill(pid, 0));
    const again = await ensureEngine({ node: engineNode, entry: fileURLToPath(main), profileRoot: root });
    assert.equal(again.started, false);
    assert.equal(again.client.pid, pid);
    await again.client.request({ op: 'engine.stop' }).catch(() => undefined);
    again.client.close();
    for (let i = 0; i < 60; i++) { try { process.kill(pid, 0); await delay(100); } catch { break; } }
  } finally {
    client?.close();
    for (let i = 0; i < 8; i++) { try { rmSync(root, { recursive: true, force: true }); break; } catch { await delay(300); } }
  }
});

// ---- P-01: provider settings, background imports and statuses through the real engine ----
test('engine-settings-providers-and-import', { timeout: 60000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-ipc-'));
  const engine = await launch(root);
  try {
    const client = await EngineClient.attach(root);
    const poll = async <T>(op: Record<string, unknown>, done: (value: T) => boolean) => {
      for (let i = 0; i < 200; i++) {
        const value = (await client.request(op)) as T;
        if (done(value)) return value;
        await delay(100);
      }
      throw new Error('POLL_TIMEOUT');
    };
    // Nothing is enabled until the student turns it on.
    const listed = await poll<{ checked: boolean; settings: { order: string[] }; providers: { providerId: string; enabled: boolean }[] }>({ op: 'providers.list' }, (v) => v.checked);
    assert.deepEqual(listed.settings.order, []);
    assert.ok(listed.providers.some((p) => p.providerId === 'claude') && listed.providers.every((p) => !p.enabled));
    const saved = await client.request({ op: 'settings.save', settings: { order: ['claude'], roles: { writing: null, checking: null }, payPerUse: {}, custom: [] } });
    assert.deepEqual((saved as { order: string[] }).order, ['claude']);
    await assert.rejects(client.request({ op: 'settings.save', settings: { order: ['nope'] } }), /INVALID_SETTINGS/);
    // Files arrive in the profile inbox (written by the trusted main process); the engine imports them.
    const inboxId = '0f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a0b';
    const inbox = join(root, 'inbox', inboxId);
    mkdirSync(inbox, { recursive: true });
    writeFileSync(join(inbox, 'brief.md'), '# Essay\n\nWrite 500 words comparing two file formats.\n');
    await client.request({ op: 'assignment.import', inboxId, title: 'Format essay', course: 'Info 101', due: '2026-12-20' });
    const imported = await poll<{ inboxId: string; state: string; workId: string | null }[]>({ op: 'assignment.imports' }, (v) => v.some((e) => e.state !== 'IMPORTING'));
    assert.equal(imported[0].state, 'ADDED');
    assert.equal(existsSync(inbox), false);
    const today = (await client.request({ op: 'today.list' })) as { items: { workId: string; assignment: { title: string; course: string; due: string } }[] };
    assert.equal(today.items.length, 1);
    assert.deepEqual(today.items[0].assignment, { title: 'Format essay', course: 'Info 101', due: '2026-12-20' });
    client.close();
  } finally { await engine.stop(); rmSync(root, { recursive: true, force: true }); }
});
