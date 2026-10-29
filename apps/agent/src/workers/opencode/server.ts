import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';
import { readFileSync } from 'node:fs';
import { assertPrivateExecutable } from './private-server.ts';
import type { ExecutableIdentity, PrivateRuntime } from './private-server.ts';
import { inspectCapabilities } from './capabilities.ts';
import { safeGeneratedConfiguration } from './startup.ts';
import { NativeEventDecoder } from './events.ts';
import type { NativeEventFrame } from './events.ts';

export interface PrivateServer {
  readonly id: string;
  readonly profileId: string;
  readonly executableHash: string;
  readonly schemaDigest: string;
}

interface ServerState {
  runtime: PrivateRuntime;
  executable: ExecutableIdentity;
  child: ChildProcessWithoutNullStreams;
  closed: Promise<void>;
  endpoint: string;
  port: number;
  authorization: string;
  stopped: boolean;
  stopping?: Promise<void>;
  streams: Set<AbortController>;
}

const servers = new WeakMap<PrivateServer, ServerState>();
const runtimeServers = new Map<string, ServerState>();
const metadataPaths = new Set([
  '/openapi.json',
  '/api/config',
  '/api/model',
  '/api/model/default',
  '/api/provider',
  '/api/agent',
]);
const MAX_METADATA_BYTES = 16 * 1024 * 1024;

export function serverMetadataPath(path: string): string {
  if (!metadataPaths.has(path)) throw new Error('UNSAFE_METADATA_OPERATION');
  return path;
}

export function parseServerGreeting(text: string): { endpoint: string; port: number } {
  try {
    if (Buffer.byteLength(text) > 4096) throw new Error();
    const value: unknown = JSON.parse(text);
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.keys(value).length !== 1 ||
      !Object.hasOwn(value, 'url') ||
      typeof (value as { url: unknown }).url !== 'string'
    )
      throw new Error();
    const url = new URL((value as { url: string }).url),
      port = Number(url.port);
    if (
      url.protocol !== 'http:' ||
      url.hostname !== '127.0.0.1' ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      !Number.isSafeInteger(port) ||
      port <= 0 ||
      port === 4096
    )
      throw new Error();
    return { endpoint: url.origin, port };
  } catch {
    throw new Error('UNVERIFIED_SERVER_GREETING');
  }
}

export function listenerOwnedBy(snapshot: string, port: number, pid: number): boolean {
  if (
    !Number.isSafeInteger(port) ||
    port <= 0 ||
    port > 65535 ||
    !Number.isSafeInteger(pid) ||
    pid <= 0
  )
    return false;
  const listeners = snapshot
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter(
      (fields) =>
        fields.length === 5 &&
        fields[0] === 'TCP' &&
        fields[3] === 'LISTENING' &&
        fields[1].endsWith(':' + port),
    );
  return (
    listeners.length === 1 &&
    listeners[0][1] === '127.0.0.1:' + port &&
    Number(listeners[0][4]) === pid
  );
}

function ownedListener(state: ServerState): boolean {
  const systemRoot = state.runtime.environment.SystemRoot;
  if (
    !systemRoot ||
    !Number.isSafeInteger(state.child.pid) ||
    state.child.exitCode !== null ||
    state.child.signalCode !== null
  )
    return false;
  const result = spawnSync(join(systemRoot, 'System32', 'netstat.exe'), ['-ano', '-p', 'tcp'], {
    env: state.runtime.environment,
    windowsHide: true,
    timeout: 10000,
    encoding: 'utf8',
    maxBuffer: 1048576,
  });
  return result.status === 0 && listenerOwnedBy(result.stdout, state.port, state.child.pid!);
}

function active(state: ServerState): void {
  if (state.stopped || !ownedListener(state)) throw new Error('PRIVATE_SERVER_UNAVAILABLE');
  assertPrivateExecutable(state.runtime, state.executable);
}

async function deadline<T>(promise: Promise<T>, milliseconds: number, code: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(code)), milliseconds);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function stop(state: ServerState): Promise<void> {
  if (state.stopping) return state.stopping;
  if (state.stopped && (state.child.exitCode !== null || state.child.signalCode !== null)) return;
  state.stopped = true;
  state.authorization = '';
  for (const controller of state.streams) controller.abort();
  state.stopping = (async () => {
    state.child.stdin.end();
    try {
      await deadline(state.closed, 3000, 'SERVER_EOF_TIMEOUT');
      return;
    } catch {
      /* owned tree fallback */
    }
    if (
      state.child.exitCode === null &&
      state.child.signalCode === null &&
      Number.isSafeInteger(state.child.pid)
    ) {
      const systemRoot = state.runtime.environment.SystemRoot;
      if (!systemRoot) throw new Error('OWNED_TREE_UNAVAILABLE');
      const result = spawnSync(
        join(systemRoot, 'System32', 'taskkill.exe'),
        ['/PID', String(state.child.pid), '/T', '/F'],
        {
          env: state.runtime.environment,
          windowsHide: true,
          timeout: 10000,
          encoding: 'utf8',
          maxBuffer: 65536,
        },
      );
      if (result.error || (result.status !== 0 && state.child.exitCode === null))
        throw new Error('OWNED_TREE_KILL_FAILED');
    }
    await deadline(state.closed, 10000, 'OWNED_TREE_CLOSE_TIMEOUT');
  })();
  try {
    await state.stopping;
  } finally {
    state.stopping = undefined;
  }
}

async function fetchMetadata(
  state: ServerState,
  path: string,
  authorization: string | undefined,
  origin?: string,
) {
  active(state);
  const headers: Record<string, string> = {};
  if (authorization !== undefined) headers.authorization = authorization;
  if (origin !== undefined) headers.origin = origin;
  const response = await fetch(state.endpoint + serverMetadataPath(path), {
    method: 'GET',
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  return response;
}

async function readJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('INVALID_METADATA_RESPONSE');
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.length;
      if (bytes > MAX_METADATA_BYTES) throw new Error('METADATA_RESPONSE_TOO_LARGE');
      chunks.push(Buffer.from(next.value));
    }
    return JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)),
    ) as unknown;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// This adapter deliberately exposes no prompt/run/auth/config-write/general HTTP
// method. The worker controller must establish route/packet/audit gates before a
// separately implemented inference operation can exist.
export async function startPrivateServer(
  runtime: PrivateRuntime,
  executable: ExecutableIdentity,
): Promise<PrivateServer> {
  assertPrivateExecutable(runtime, executable);
  if (runtimeServers.has(runtime.profileId)) throw new Error('PRIVATE_SERVER_ALREADY_RUNNING');
  if (
    !safeGeneratedConfiguration(JSON.parse(readFileSync(runtime.configPath, 'utf8')), runtime.root)
  )
    throw new Error('GENERATED_RUNTIME_CONFIG_REQUIRED');
  const password = randomBytes(32).toString('base64url');
  const environment = { ...runtime.environment, OPENCODE_SERVER_PASSWORD: password };
  const child = spawn(
    executable.path,
    ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0'],
    { env: environment, cwd: runtime.root, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
  );
  delete (environment as NodeJS.ProcessEnv).OPENCODE_SERVER_PASSWORD;
  let settleGreeting: (text: string) => void = () => {};
  let failGreeting: (error: Error) => void = () => {};
  const greeting = new Promise<string>((resolveGreeting, rejectGreeting) => {
    settleGreeting = resolveGreeting;
    failGreeting = rejectGreeting;
  });
  let closedResolve: () => void = () => {};
  const closed = new Promise<void>((resolveClose) => {
    closedResolve = resolveClose;
  });
  const state: ServerState = {
    runtime,
    executable,
    child,
    closed,
    endpoint: '',
    port: 0,
    authorization: 'Basic ' + Buffer.from('opencode:' + password).toString('base64'),
    stopped: false,
    streams: new Set(),
  };
  runtimeServers.set(runtime.profileId, state);
  let greetingBytes = Buffer.alloc(0),
    stderrBytes = 0;
  child.once('error', () => failGreeting(new Error('PRIVATE_SERVER_START_FAILED')));
  child.once('close', () => {
    state.stopped = true;
    state.authorization = '';
    for (const controller of state.streams) controller.abort();
    if (runtimeServers.get(runtime.profileId) === state) runtimeServers.delete(runtime.profileId);
    closedResolve();
    failGreeting(new Error('PRIVATE_SERVER_CLOSED'));
  });
  child.stdin.on('error', () => {});
  child.stdout.on('data', (chunk: Buffer) => {
    greetingBytes = Buffer.concat([greetingBytes, chunk]);
    if (greetingBytes.length > 4096) {
      failGreeting(new Error('UNVERIFIED_SERVER_GREETING'));
      child.stdin.end();
      return;
    }
    if (greetingBytes.includes(10)) settleGreeting(greetingBytes.toString('utf8'));
  });
  // Native stderr is never exposed: it may contain paths, payloads or secrets.
  child.stderr.on('data', (chunk: Buffer) => {
    stderrBytes += chunk.length;
    if (stderrBytes > 65536) child.stdin.end();
  });
  try {
    const parsed = parseServerGreeting(
      await deadline(greeting, 30000, 'PRIVATE_SERVER_START_TIMEOUT'),
    );
    state.endpoint = parsed.endpoint;
    state.port = parsed.port;
    if (!ownedListener(state)) throw new Error('UNVERIFIED_PRIVATE_LISTENER');
    for (const authorization of [
      undefined,
      'Basic ' + Buffer.from('wrong:wrong').toString('base64'),
    ]) {
      const response = await fetchMetadata(state, '/openapi.json', authorization);
      const status = response.status;
      await response.body?.cancel();
      if (status !== 401) throw new Error('PRIVATE_SERVER_AUTH_UNVERIFIED');
    }
    const response = await fetchMetadata(state, '/openapi.json', state.authorization);
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new Error('PRIVATE_SERVER_AUTH_UNVERIFIED');
    }
    const capabilities = inspectCapabilities(await readJson(response));
    const cors = await fetchMetadata(
      state,
      '/openapi.json',
      state.authorization,
      'https://untrusted.invalid',
    );
    const origin = cors.headers.get('access-control-allow-origin');
    await cors.body?.cancel();
    if (origin !== null) throw new Error('PRIVATE_SERVER_CORS_UNVERIFIED');
    active(state);
    const handle = Object.freeze({
      id: randomUUID(),
      profileId: runtime.profileId,
      executableHash: executable.sha256,
      schemaDigest: capabilities.schemaDigest,
    });
    servers.set(handle, state);
    return handle;
  } catch {
    await stop(state);
    throw new Error('PRIVATE_SERVER_START_FAILED');
  }
}

function stateFor(server: PrivateServer): ServerState {
  const state = servers.get(server);
  if (!state) throw new Error('UNOWNED_PRIVATE_SERVER');
  return state;
}

export async function readServerMetadata(server: PrivateServer, path: string): Promise<unknown> {
  serverMetadataPath(path);
  const state = stateFor(server);
  try {
    const response = await fetchMetadata(state, path, state.authorization);
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new Error();
    }
    const value = await readJson(response);
    active(state);
    return value;
  } catch {
    await stop(state);
    throw new Error('PRIVATE_METADATA_UNAVAILABLE');
  }
}

export async function stopPrivateServer(server: PrivateServer): Promise<void> {
  await stop(stateFor(server));
}

// The stream is untrusted wire data, not an eligible route or WorkerEvent audit.
// Session/model/sequence interpretation is a separate controller responsibility.
export async function* readProtocolEvents(
  server: PrivateServer,
  options: {
    signal: AbortSignal;
    maximumFrameBytes: number;
    idleTimeoutMs: number;
  },
): AsyncGenerator<NativeEventFrame> {
  const state = stateFor(server);
  const decoder = new NativeEventDecoder(options.maximumFrameBytes);
  if (
    options.maximumFrameBytes > MAX_METADATA_BYTES ||
    !Number.isSafeInteger(options.idleTimeoutMs) ||
    options.idleTimeoutMs < 1 ||
    options.idleTimeoutMs > 60000
  )
    throw new Error('INVALID_EVENT_LIMIT');
  active(state);
  const controller = new AbortController();
  state.streams.add(controller);
  const signal = AbortSignal.any([options.signal, controller.signal]);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let headerTimer: NodeJS.Timeout | undefined;
  try {
    headerTimer = setTimeout(() => controller.abort(), 10000);
    const response = await fetch(state.endpoint + '/api/event', {
      method: 'GET',
      headers: { authorization: state.authorization, accept: 'text/event-stream' },
      redirect: 'error',
      signal,
    });
    clearTimeout(headerTimer);
    headerTimer = undefined;
    if (
      response.status !== 200 ||
      response.headers.get('content-type')?.split(';')[0].trim() !== 'text/event-stream'
    ) {
      await response.body?.cancel();
      throw new Error('UNVERIFIED_NATIVE_EVENT_STREAM');
    }
    reader = response.body?.getReader();
    if (!reader) throw new Error('UNVERIFIED_NATIVE_EVENT_STREAM');
    for (;;) {
      const chunk = await deadline(
        reader.read(),
        options.idleTimeoutMs,
        'NATIVE_EVENT_STREAM_TIMEOUT',
      );
      if (chunk.done) {
        decoder.finish();
        if (!options.signal.aborted && !state.stopped)
          throw new Error('UNEXPECTED_NATIVE_STREAM_END');
        return;
      }
      for (const frame of decoder.push(chunk.value)) yield frame;
    }
  } catch {
    if (!options.signal.aborted && !state.stopped) {
      await stop(state);
      throw new Error('UNVERIFIED_NATIVE_EVENT_STREAM');
    }
  } finally {
    if (headerTimer) clearTimeout(headerTimer);
    controller.abort();
    await reader?.cancel().catch(() => {});
    state.streams.delete(controller);
  }
}
