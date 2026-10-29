// Exercise the production metadata-only owned-server adapter. No prompts,
// sessions, auth onboarding, arbitrary URLs or model calls are exposed here.
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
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
} from '../../apps/agent/src/workers/opencode/server.ts';
import {
  buildConfiguration,
  writeRuntimeConfiguration,
  verifyConfigurationSources,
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
      note: 'No account/entitlement/closure, permissions/events or worker tree proof.',
    }),
  );
  await stopPrivateServer(server);
  let retired = false;
  try {
    await readServerMetadata(server, '/api/config');
  } catch {
    retired = true;
  }
  if (!retired) throw new Error('RETIRED_SERVER_USABLE');
  console.log(JSON.stringify({ status: 'SERVER_RETIRED', metadataRefused: retired }));
} finally {
  if (server) await stopPrivateServer(server);
  if (dirname(resolve(root)) !== resolve(tmpdir()) || !root.includes('academic-server-adapter-'))
    throw new Error('UNSAFE_PROBE_CLEANUP');
  rmSync(root, { recursive: true, force: true });
}
