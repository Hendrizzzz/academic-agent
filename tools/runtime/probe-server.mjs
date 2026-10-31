// Exercise the production metadata-only owned-server adapter. No prompts,
// auth onboarding, arbitrary URLs or model calls are exposed here. The bounded
// permission probe creates metadata-only sessions and can reject, never grant.
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createPrivateRuntime,
  inspectExecutable,
  readPrivateMetadata,
} from '../../apps/agent/src/workers/opencode/private-server.ts';
import {
  startPrivateServer,
  readServerMetadata,
  stopPrivateServer,
  readProtocolEvents,
  probeNativePermissions,
} from '../../apps/agent/src/workers/opencode/server.ts';
import {
  buildConfiguration,
  writeRuntimeConfiguration,
  verifyConfigurationSources,
  normalizeConfiguration,
} from '../../apps/agent/src/workers/opencode/configuration.ts';
import {
  parseCatalog,
  classifyCost,
  modelKey,
  unwrap,
} from '../../apps/agent/src/workers/opencode/catalog.ts';

if (process.argv.length !== 3) throw new Error('USAGE_ABSOLUTE_OPENCODE_EXECUTABLE_REQUIRED');
const root = mkdtempSync(join(tmpdir(), 'academic-server-adapter-'));
let server;
try {
  const runtime = createPrivateRuntime(root),
    executable = inspectExecutable(process.argv[2], runtime);
  const discoveryConfiguration = JSON.parse(readFileSync(runtime.configPath, 'utf8'));
  const discoveryResponse = readPrivateMetadata(runtime, executable, '/api/config');
  let discoverySources;
  try {
    discoverySources = verifyConfigurationSources(
      runtime,
      discoveryResponse,
      discoveryConfiguration,
    );
  } catch (error) {
    const document = unwrap(discoveryResponse)?.find((source) => source.type === 'document');
    const differences = [];
    const shape = (value) =>
      value === undefined
        ? 'undefined'
        : value === null
          ? 'null'
          : typeof value === 'object'
            ? { type: Array.isArray(value) ? 'array' : 'object', keys: Object.keys(value) }
            : typeof value === 'boolean' || typeof value === 'number'
              ? value
              : typeof value;
    function compare(expected, actual, path = '') {
      if (JSON.stringify(expected) === JSON.stringify(actual)) return;
      if (
        expected &&
        actual &&
        typeof expected === 'object' &&
        typeof actual === 'object' &&
        !Array.isArray(expected) &&
        !Array.isArray(actual)
      ) {
        for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)]))
          compare(expected[key], actual[key], path + '.' + key);
      } else differences.push({ path, expected: shape(expected), actual: shape(actual) });
    }
    compare(normalizeConfiguration(discoveryConfiguration), normalizeConfiguration(document?.info));
    console.log(JSON.stringify({ status: 'DISCOVERY_DRIFT_DIAGNOSTIC', differences }));
    throw error;
  }
  console.log(
    JSON.stringify({
      status: 'DISCOVERY_CONFIG_READBACK',
      verified: discoverySources.verified,
      warming: discoveryConfiguration.warming,
      share: discoveryConfiguration.share,
      update: discoveryConfiguration.update,
      compactionAuto: discoveryConfiguration.compaction.auto,
    }),
  );
  const catalog = parseCatalog(readPrivateMetadata(runtime, executable, '/api/model'));
  const selected = catalog.find((model) => model.enabled && classifyCost(model.cost) === 'FREE');
  if (!selected) throw new Error('WAITING_MODEL');
  const workspace = join(runtime.profileRoot, 'workspaces', 'metadata-only-probe');
  mkdirSync(workspace, { recursive: true });
  const configuration = buildConfiguration({
    model: modelKey(selected),
    catalog,
    workspace,
    runtimeRoot: runtime.root,
  });
  writeRuntimeConfiguration(runtime, configuration);
  server = await startPrivateServer(runtime, executable);
  assert.match(server.configurationDigest, /^[a-f0-9]{64}$/);
  assert.match(server.sourceDigest, /^[a-f0-9]{64}$/);
  let secondServerRefused = false;
  try {
    await startPrivateServer(runtime, executable);
  } catch (error) {
    secondServerRefused = error.message === 'PRIVATE_SERVER_ALREADY_RUNNING';
  }
  if (!secondServerRefused) throw new Error('DUPLICATE_NATIVE_SERVER');
  const sources = verifyConfigurationSources(
    runtime,
    await readServerMetadata(server, '/api/config'),
    configuration,
  );
  const liveCatalog = parseCatalog(await readServerMetadata(server, '/api/model'));
  const providers = unwrap(await readServerMetadata(server, '/api/provider'));
  const api = await readServerMetadata(server, '/openapi.json');
  const wanted = new Set([
    'event.subscribe',
    'session.create',
    'session.permission.create',
    'session.permission.reply',
    'session.interrupt',
  ]);
  const operations = [];
  for (const [path, methods] of Object.entries(api.paths))
    for (const [method, spec] of Object.entries(methods))
      if (wanted.has(spec.operationId) || /stats|usage|provider\.get/.test(spec.operationId ?? ''))
        operations.push({
          method,
          path,
          operationId: spec.operationId,
          parameters: spec.parameters,
          requestBody: spec.requestBody,
          responses: spec.responses,
        });
  console.log(
    JSON.stringify({
      status: 'DECLARATIONS_ONLY',
      operations,
      permissionID: api.components.schemas['Permission.ID'],
      invalidRequest: api.components.schemas.InvalidRequestErrorEncoded,
      providerEntries: Array.isArray(providers)
        ? providers.map((provider) => ({
            id: provider.id,
            fields: Object.keys(provider),
            authFields:
              provider.auth && typeof provider.auth === 'object' ? Object.keys(provider.auth) : [],
            settingsFields:
              provider.settings && typeof provider.settings === 'object'
                ? Object.keys(provider.settings)
                : [],
            publicKeyLiteral: provider.settings?.apiKey === 'public',
            activationFields:
              provider.activation && typeof provider.activation === 'object'
                ? Object.keys(provider.activation)
                : [],
            activation:
              typeof provider.activation === 'string' &&
              /^[A-Za-z_-]{1,64}$/.test(provider.activation)
                ? provider.activation
                : 'NOT_A_SIMPLE_ENUM',
            endpoint:
              typeof provider.settings?.baseURL === 'string'
                ? (() => {
                    const u = new URL(provider.settings.baseURL);
                    return { protocol: u.protocol, hostname: u.hostname, path: u.pathname };
                  })()
                : null,
          }))
        : 'UNKNOWN',
    }),
  );
  const permissionObservation = await probeNativePermissions(server);
  console.log(JSON.stringify({ status: 'NATIVE_PERMISSION_OBSERVATION', ...permissionObservation }));
  assert.equal(permissionObservation.workspaceRead, 'allow');
  assert.equal(permissionObservation.privateRead, 'deny');
  assert.equal(permissionObservation.shell, 'deny');
  assert.equal(permissionObservation.web, 'deny');
  assert.equal(permissionObservation.integration, 'deny');
  assert.equal(permissionObservation.sessionAskOverride, 'deny');
  const eventController = new AbortController();
  const events = readProtocolEvents(server, {
    signal: eventController.signal,
    maximumFrameBytes: 1048576,
    idleTimeoutMs: 10000,
  });
  const eventTimer = setTimeout(() => eventController.abort(), 5000);
  try {
    const first = await events.next();
    const data = first.value?.data;
    console.log(
      JSON.stringify({
        status: 'NATIVE_SSE_OBSERVATION',
        observed: !first.done,
        event: first.value?.event,
        idPresent: first.value?.id !== undefined,
        dataFields: data && typeof data === 'object' ? Object.keys(data) : [],
        eventType:
          data &&
          typeof data === 'object' &&
          typeof data.type === 'string' &&
          /^[A-Za-z0-9_.:/-]{1,128}$/.test(data.type)
            ? data.type
            : null,
        secondServerRefused,
        auditVerified: false,
      }),
    );
    const pending = events.next().then(
      (result) => ({ kind: 'RETURNED', done: result.done }),
      (error) => ({ kind: 'FAILED', code: error.message }),
    );
    eventController.abort();
    const outcome = await pending;
    assert.deepEqual(outcome, { kind: 'RETURNED', done: true });
    console.log(JSON.stringify({ status: 'CALLER_ABORT_STREAM_CHECK', outcome }));
  } finally {
    clearTimeout(eventTimer);
    eventController.abort();
    await events.return();
  }
  console.log(
    JSON.stringify({
      status: 'OWNED_AUTHENTICATED_METADATA_ONLY',
      executableVersion: executable.version,
      executableSha256: executable.sha256,
      schemaDigest: server.schemaDigest,
      sourcesVerified: sources.verified,
      configDigest: sources.configurationDigest,
      sourceDigest: sources.sourceDigest,
      models: liveCatalog.length,
      listedProviderEntries: Array.isArray(providers) ? providers.length : 'UNKNOWN',
      liveInferenceEligible: false,
      note: 'No account/entitlement/closure, pending-ask, hard-tool/event audit or worker tree proof.',
    }),
  );
  const unexpectedController = new AbortController();
  const unexpectedEvents = readProtocolEvents(server, {
    signal: unexpectedController.signal,
    maximumFrameBytes: 1048576,
    idleTimeoutMs: 10000,
  });
  try {
    assert.equal((await unexpectedEvents.next()).done, false);
    const pending = unexpectedEvents.next().then(
      (result) => ({ kind: 'RETURNED', done: result.done }),
      (error) => ({ kind: 'FAILED', code: error.message }),
    );
    await stopPrivateServer(server);
    const outcome = await pending;
    console.log(JSON.stringify({ status: 'EXTERNAL_STOP_STREAM_CHECK', outcome }));
    assert.deepEqual(outcome, { kind: 'FAILED', code: 'PRIVATE_SERVER_STOPPED' });
  } finally {
    unexpectedController.abort();
    await unexpectedEvents.return();
  }
  let retired = false;
  try {
    await readServerMetadata(server, '/api/config');
  } catch {
    retired = true;
  }
  if (!retired) throw new Error('RETIRED_SERVER_USABLE');
  console.log(JSON.stringify({ status: 'SERVER_RETIRED', metadataRefused: retired }));
  server = await startPrivateServer(runtime, executable);
  const changedWorkspace = join(runtime.profileRoot, 'workspaces', 'reconfigured-probe');
  mkdirSync(changedWorkspace, { recursive: true });
  writeRuntimeConfiguration(
    runtime,
    buildConfiguration({
      model: modelKey(selected),
      catalog,
      workspace: changedWorkspace,
      runtimeRoot: runtime.root,
    }),
  );
  let driftRefused = false;
  try {
    await readServerMetadata(server, '/api/config');
  } catch {
    driftRefused = true;
  }
  console.log(JSON.stringify({ status: 'CHANGED_CONFIG_HANDLE_CHECK', driftRefused }));
  assert.equal(driftRefused, true);
} finally {
  if (server) await stopPrivateServer(server);
  if (dirname(resolve(root)) !== resolve(tmpdir()) || !root.includes('academic-server-adapter-'))
    throw new Error('UNSAFE_PROBE_CLEANUP');
  rmSync(root, { recursive: true, force: true });
}
