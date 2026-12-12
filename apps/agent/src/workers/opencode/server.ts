import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';
import { readFileSync } from 'node:fs';
import { assertPrivateExecutable } from './private-server.ts';
import type { ExecutableIdentity, PrivateRuntime } from './private-server.ts';
import { inspectCapabilities } from './capabilities.ts';
import { safeGeneratedConfiguration, configurationHash } from './startup.ts';
import { verifyConfigurationSources } from './configuration.ts';
import { NativeEventDecoder } from './events.ts';
import type { NativeEventFrame } from './events.ts';
import { nativeListenerOwned } from './listeners.ts';
import { directInferenceGet, directInferencePost, directLoopbackGet, directProbePost } from './loopback.ts';
import { runPrompt } from './inference.ts';
import type { PromptResult } from './inference.ts';
import { assertCurrentRoute } from './eligibility.ts';
import type { EligibleRoute, RouteEvidence } from './eligibility.ts';
import { classifyCost, modelKey, parseCatalog, unwrap } from './catalog.ts';
import type { ProbePostOperation } from './protocol-requests.ts';
import { observeServerOutput } from './server-output.ts';
import { injectionEnvironment } from './onboarding.ts';
import { registerOwnedProcess, terminateOwnedTree } from '../shared/process-tree.ts';
import type { ProviderInjection } from './onboarding.ts';
export { listenerOwnedBy } from './listeners.ts';

export interface PrivateServer {
  readonly id: string;
  readonly profileId: string;
  readonly executableHash: string;
  readonly schemaDigest: string;
  readonly configurationDigest: string;
  readonly sourceDigest: string;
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
  configurationFileHash: string;
  configuredModel: string;
  workspace: string;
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

function ownedListener(state: ServerState): boolean {
  const systemRoot = state.runtime.environment.SystemRoot;
  if (
    !systemRoot ||
    !Number.isSafeInteger(state.child.pid) ||
    state.child.exitCode !== null ||
    state.child.signalCode !== null
  )
    return false;
  return nativeListenerOwned(state.port, state.child.pid!);
}

function active(state: ServerState): void {
  if (state.stopped || !ownedListener(state)) throw new Error('PRIVATE_SERVER_UNAVAILABLE');
  assertPrivateExecutable(state.runtime, state.executable);
  if (configurationHash(state.runtime.configPath) !== state.configurationFileHash)
    throw new Error('PRIVATE_SERVER_CONFIG_DRIFT');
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
      // Registered at spawn; verifies that the whole descendant tree is gone.
      try {
        terminateOwnedTree(state.child.pid!, systemRoot);
      } catch (error) {
        // A child that exited on its own between the check and the kill is not a failure.
        if (state.child.exitCode === null && state.child.signalCode === null) throw error;
      }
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
  const response = await directLoopbackGet(
    state.endpoint,
    serverMetadataPath(path),
    headers,
    AbortSignal.timeout(10000),
  );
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
  injection?: ProviderInjection,
): Promise<PrivateServer> {
  assertPrivateExecutable(runtime, executable);
  if (runtimeServers.has(runtime.profileId)) throw new Error('PRIVATE_SERVER_ALREADY_RUNNING');
  const expectedConfiguration = JSON.parse(readFileSync(runtime.configPath, 'utf8'));
  const configurationFileHash = configurationHash(runtime.configPath);
  if (!safeGeneratedConfiguration(expectedConfiguration, runtime.root))
    throw new Error('GENERATED_RUNTIME_CONFIG_REQUIRED');
  const password = randomBytes(32).toString('base64url');
  // The only route for a provider credential: a DPAPI-unsealed, single-use handle
  // issued for this exact runtime. Nothing is inherited from the engine environment.
  const injected = injection ? injectionEnvironment(injection, runtime) : {};
  const environment = { ...runtime.environment, ...injected, OPENCODE_SERVER_PASSWORD: password };
  const child = spawn(
    executable.path,
    ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0'],
    { env: environment, cwd: runtime.root, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
  );
  registerOwnedProcess(child);
  delete (environment as NodeJS.ProcessEnv).OPENCODE_SERVER_PASSWORD;
  for (const name of Object.keys(injected)) delete (environment as NodeJS.ProcessEnv)[name];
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
    configurationFileHash,
    configuredModel: expectedConfiguration.model,
    workspace: expectedConfiguration.permissions.find((permission: { action: string; effect: string }) => permission.action === 'read' && permission.effect === 'allow').resource.slice(0, -3),
    streams: new Set(),
  };
  runtimeServers.set(runtime.profileId, state);
  child.once('close', () => {
    state.stopped = true;
    state.authorization = '';
    for (const controller of state.streams) controller.abort();
    if (runtimeServers.get(runtime.profileId) === state) runtimeServers.delete(runtime.profileId);
    closedResolve();
    failGreeting(new Error('PRIVATE_SERVER_CLOSED'));
  });
  observeServerOutput(child, settleGreeting, code => {
    failGreeting(new Error(code));
    // stop revokes handles, credentials and streams synchronously. The explicit
    // caller still awaits/verifies shutdown; this event handler cannot throw an
    // unhandled asynchronous rejection if owned-tree cleanup itself fails.
    if (!state.stopped) void stop(state).catch(() => {});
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
    const configurationResponse = await fetchMetadata(state, '/api/config', state.authorization);
    if (configurationResponse.status !== 200) {
      await configurationResponse.body?.cancel();
      throw new Error('UNVERIFIED_CONFIG_SOURCE');
    }
    const configurationSources = verifyConfigurationSources(
      runtime,
      await readJson(configurationResponse),
      expectedConfiguration,
    );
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
      configurationDigest: configurationSources.configurationDigest,
      sourceDigest: configurationSources.sourceDigest,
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

// Engine-owned diagnostic only: no caller-supplied sessions, paths, models or
// permission grants. Decisions are observations, never a confinement receipt.
export async function probeNativePermissions(server: PrivateServer): Promise<Record<string, string>> {
  const state = stateFor(server);
  active(state);
  const catalog = parseCatalog(await readServerMetadata(server, '/api/model'));
  const model = catalog.find(entry => modelKey(entry) === state.configuredModel && entry.enabled && classifyCost(entry.cost) === 'FREE');
  if (!model) throw new Error('WAITING_MODEL');
  const controller = new AbortController();
  state.streams.add(controller);
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
  async function post(operation: ProbePostOperation): Promise<unknown> {
    active(state);
    const response = await directProbePost(state.endpoint, operation, { authorization: state.authorization }, signal);
    if (response.status < 200 || response.status >= 300) {
      await response.body?.cancel();
      throw new Error(`NATIVE_PERMISSION_PROBE_${operation.kind}_HTTP_${response.status}`);
    }
    const value = response.status === 204 ? null : await readJson(response);
    active(state);
    return value;
  }
  let sessionID: string | undefined;
  try {
    const created = unwrap(await post({ kind: 'CREATE_SESSION', model: { providerID: model.providerID, id: model.id } })) as { id?: unknown };
    if (!created || typeof created.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(created.id))
      throw new Error('UNVERIFIED_PROBE_SESSION');
    sessionID = created.id;
    const observations: Record<string, string> = {};
    const requests = [
      ['workspaceRead', 'read', state.workspace + '/synthetic-protocol-probe.md'],
      ['privateRead', 'read', state.runtime.root.replaceAll('\\', '/') + '/synthetic-auth-probe.json'],
      ['shell', 'shell', 'synthetic-never-executed'],
      ['web', 'webfetch', 'https://untrusted.invalid/protocol-probe'],
      ['integration', 'mcp', 'synthetic-disabled-integration'],
    ];
    for (const [name, action, resource] of requests) {
      const requestID = 'per' + randomUUID();
      const result = unwrap(await post({ kind: 'REQUEST_PERMISSION', sessionID, requestID, action, resources: [resource] })) as { id?: unknown; effect?: unknown };
      if (!result || result.id !== requestID || !['allow', 'deny', 'ask'].includes(result.effect as string))
        throw new Error('UNVERIFIED_PERMISSION_DECISION');
      observations[name] = result.effect as string;
    }
    await post({ kind: 'INTERRUPT_SESSION', sessionID });
    const askSession = unwrap(await post({ kind: 'CREATE_SESSION', model: { providerID: model.providerID, id: model.id }, askOnly: true })) as { id?: unknown };
    if (!askSession || typeof askSession.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(askSession.id))
      throw new Error('UNVERIFIED_PROBE_SESSION');
    const askSessionID = askSession.id, requestID = 'per' + randomUUID();
    const overrideResult = unwrap(await post({ kind: 'REQUEST_PERMISSION', sessionID: askSessionID, requestID, action: 'academic.protocol.ask', resources: ['synthetic-protocol-only'] })) as { id?: unknown; effect?: unknown };
    if (!overrideResult || overrideResult.id !== requestID || overrideResult.effect !== 'deny')
      throw new Error('UNVERIFIED_PERMISSION_DECISION');
    // Native v2.1.4 denies this session override immediately. There was no
    // pending ask and no rejection lifecycle was exercised by this observation.
    observations.sessionAskOverride = 'deny';
    await post({ kind: 'INTERRUPT_SESSION', sessionID: askSessionID });
    return Object.freeze(observations);
  } catch (error) {
    // A timeout may leave an ask pending. Retire the entire owned server rather
    // than granting a permission or leaving the probe running unattended.
    controller.abort();
    await stop(state);
    const code = error instanceof Error && /^(?:NATIVE_PERMISSION_PROBE_[A-Z_]+_HTTP_[0-9]{3}|UNVERIFIED_PROBE_SESSION|UNVERIFIED_PERMISSION_DECISION)$/.test(error.message)
      ? error.message : 'UNVERIFIED_NATIVE_PERMISSION_PROTOCOL';
    throw new Error(code);
  } finally {
    controller.abort();
    state.streams.delete(controller);
  }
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
    const response = await directLoopbackGet(
      state.endpoint,
      '/api/event',
      { authorization: state.authorization, accept: 'text/event-stream' },
      signal,
    );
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
        if (!options.signal.aborted) throw new Error('UNEXPECTED_NATIVE_STREAM_END');
        return;
      }
      for (const frame of decoder.push(chunk.value)) {
        if (options.signal.aborted) return;
        if (state.stopped) throw new Error('PRIVATE_SERVER_STOPPED');
        yield frame;
      }
    }
  } catch {
    if (!options.signal.aborted) {
      const failure = state.stopped ? 'PRIVATE_SERVER_STOPPED' : 'UNVERIFIED_NATIVE_EVENT_STREAM';
      await stop(state);
      throw new Error(failure);
    }
  } finally {
    if (headerTimer) clearTimeout(headerTimer);
    controller.abort();
    await reader?.cancel().catch(() => {});
    state.streams.delete(controller);
  }
}

// The single production path that can start inference. Every gate is evaluated here, in order,
// before any request: a trusted engine-issued LIVE route (never a fixture), freshly refreshed
// evidence bound to this dispatch, the route's model being exactly the model this private server
// was configured with, the server/config/executable still owned and unchanged, and the catalog
// (re-read, metadata only) still listing that model as enabled and FREE. The same route gate is
// re-evaluated before the session and again before the prompt. Output is untrusted text.
export async function promptOnRoute(
  server: PrivateServer,
  input: {
    route: EligibleRoute;
    current: () => RouteEvidence;
    dispatchRequest: unknown;
    text: string;
    signal: AbortSignal;
    deadlineMs?: number;
    pollMs?: number;
  },
): Promise<PromptResult> {
  const state = stateFor(server);
  const gate = () => {
    active(state);
    assertCurrentRoute(input.route, input.current(), input.dispatchRequest, 'LIVE_METADATA');
    if (modelKey({ providerID: input.route.providerId, id: input.route.modelId }) !== state.configuredModel)
      throw new Error('ROUTE_MODEL_NOT_CONFIGURED');
  };
  gate();
  const catalog = parseCatalog(await readServerMetadata(server, '/api/model'));
  const entry = catalog.find(
    (model) => modelKey(model) === state.configuredModel && model.enabled && classifyCost(model.cost) === 'FREE',
  );
  if (!entry) throw new Error('WAITING_MODEL');
  const headers = { authorization: state.authorization };
  const readBody = async (response: Response): Promise<unknown> => {
    try {
      return response.status === 204 ? null : await readJson(response);
    } catch {
      return null;
    }
  };
  const result = await runPrompt(
    {
      async post(path, body, signal) {
        const response = await directInferencePost(state.endpoint, { path, ...(body !== undefined ? { body } : {}) }, headers, signal);
        return { status: response.status, json: await readBody(response) };
      },
      async get(path, signal) {
        const response = await directInferenceGet(state.endpoint, path, headers, signal);
        return { status: response.status, json: await readBody(response) };
      },
    },
    {
      model: { providerID: input.route.providerId, id: input.route.modelId },
      text: input.text,
      pollMs: input.pollMs ?? 750,
      deadlineMs: input.deadlineMs ?? 10 * 60 * 1000,
      signal: input.signal,
      gate,
    },
  );
  active(state);
  return result;
}
