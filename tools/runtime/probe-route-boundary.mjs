// No-inference selection probe against a disposable private runtime. Never sends
// a prompt, connects an account, modifies a global profile or calls a paid model.
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import {
  createPrivateRuntime,
  inspectExecutable,
  readPrivateMetadata,
  probeModelSelection,
} from '../../apps/agent/src/workers/opencode/private-server.ts';
import {
  parseCatalog,
  classifyCost,
  modelKey,
  unwrap,
} from '../../apps/agent/src/workers/opencode/catalog.ts';
import { inspectCapabilities } from '../../apps/agent/src/workers/opencode/capabilities.ts';
import {
  buildConfiguration,
  writeRuntimeConfiguration,
  verifyConfigurationSources,
} from '../../apps/agent/src/workers/opencode/configuration.ts';

if (process.argv.length !== 3) throw new Error('USAGE_ABSOLUTE_OPENCODE_EXECUTABLE_REQUIRED');
const root = mkdtempSync(join(tmpdir(), 'academic-opencode-boundary-'));
try {
  const runtime = createPrivateRuntime(root),
    executable = inspectExecutable(process.argv[2], runtime);
  const capabilities = inspectCapabilities(
    readPrivateMetadata(runtime, executable, '/openapi.json'),
  );
  const catalog = parseCatalog(readPrivateMetadata(runtime, executable, '/api/model'));
  const primary =
    catalog.find(
      (model) =>
        model.id === 'deepseek-v4.1-flash-free' &&
        model.enabled &&
        classifyCost(model.cost) === 'FREE',
    ) ?? catalog.find((model) => model.enabled && classifyCost(model.cost) === 'FREE');
  if (!primary) throw new Error('WAITING_MODEL');
  const workspace = join(runtime.profileRoot, 'workspaces', 'no-inference-probe');
  mkdirSync(workspace, { recursive: true, mode: 0o700 });
  const configuration = buildConfiguration({
    model: modelKey(primary),
    catalog,
    workspace,
    runtimeRoot: runtime.root,
  });
  // Explicitly synthetic cost metadata, not evidence of a real provider's price.
  // This exercises the same disabled-model selection control without inference.
  const disabled = { providerID: primary.providerID, id: 'academic-synthetic-paid-probe' };
  configuration.providers[primary.providerID].models[disabled.id] = {
    modelID: primary.id,
    disabled: true,
    cost: [{ input: 1, output: 1, cache: { read: 1, write: 1 } }],
  };
  writeRuntimeConfiguration(runtime, configuration);
  const configResponse = readPrivateMetadata(runtime, executable, '/api/config');
  let sources;
  try {
    sources = verifyConfigurationSources(runtime, configResponse, configuration);
  } catch (error) {
    const document = unwrap(configResponse)?.find((entry) => entry.type === 'document');
    const differences = [];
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
      } else differences.push({ path, expected, actual });
    }
    compare(configuration, document?.info);
    console.log(
      JSON.stringify({ status: 'CONFIGURATION_DRIFT', differences }).replaceAll(
        runtime.profileRoot.replaceAll('\\', '\\\\'),
        '<PRIVATE>',
      ),
    );
    throw error;
  }
  const after = parseCatalog(readPrivateMetadata(runtime, executable, '/api/model'));
  const defaultModel = unwrap(readPrivateMetadata(runtime, executable, '/api/model/default'));
  const disabledCreate = probeModelSelection(runtime, executable, 'CREATE', disabled);
  const primaryCreate = probeModelSelection(runtime, executable, 'CREATE', {
    providerID: primary.providerID,
    id: primary.id,
  });
  const session = unwrap(primaryCreate.response);
  const disabledSwitch =
    primaryCreate.accepted && typeof session?.id === 'string'
      ? probeModelSelection(runtime, executable, 'SWITCH', disabled, session.id)
      : { accepted: null, response: null };
  const report = {
    status: 'LIVE_NO_INFERENCE_PROBE',
    executableVersion: executable.version,
    executableSha256: executable.sha256,
    schemaDigest: capabilities.schemaDigest,
    configurationDigest: sources.configurationDigest,
    sourceDigest: sources.sourceDigest,
    configurationSourcesVerified: sources.verified,
    allUsableFree: after
      .filter((model) => model.enabled)
      .every((model) => classifyCost(model.cost) === 'FREE'),
    defaultModel: defaultModel && { id: defaultModel.id, providerID: defaultModel.providerID },
    syntheticDisabledModel: after.filter((model) => model.id === disabled.id),
    disabledCreate,
    primaryCreate,
    disabledSwitch,
    closureVerified: false, // Rejections must be explained; never inferred from exit status.
    note: 'Synthetic disabled-model metadata probe only; no account or live worker proof.',
  };
  console.log(
    JSON.stringify(report, (key, value) =>
      /token|secret|api.?key|password|authorization/i.test(key) ? '[REDACTED]' : value,
    ).replaceAll(runtime.profileRoot.replaceAll('\\', '\\\\'), '<PRIVATE>'),
  );
} finally {
  if (dirname(resolve(root)) !== resolve(tmpdir()) || !root.includes('academic-opencode-boundary-'))
    throw new Error('UNSAFE_PROBE_CLEANUP');
  rmSync(root, { recursive: true, force: true });
}
