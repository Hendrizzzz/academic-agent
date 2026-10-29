// Explicit live metadata probe; never calls a model, signs in, or uses the shared service.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import {
  createPrivateRuntime,
  inspectExecutable,
  readPrivateMetadata,
} from '../../apps/agent/src/workers/opencode/private-server.ts';

if (
  process.argv.length < 3 ||
  process.argv.length > 4 ||
  (process.argv[3] && process.argv[3] !== '--schema-only')
)
  throw new Error('USAGE_ABSOLUTE_OPENCODE_EXECUTABLE_REQUIRED');
const temporaryRoot = mkdtempSync(join(tmpdir(), 'academic-opencode-metadata-'));
try {
  const runtime = createPrivateRuntime(temporaryRoot);
  const executable = inspectExecutable(process.argv[2], runtime);
  const executableRelativePath = relative(runtime.root, executable.path);
  if (
    !executableRelativePath ||
    executableRelativePath === '..' ||
    executableRelativePath.startsWith('..' + sep) ||
    isAbsolute(executableRelativePath)
  )
    throw new Error('EXECUTABLE_NOT_PRIVATE');
  const api = readPrivateMetadata(runtime, executable, '/openapi.json');
  const schemas = api?.components?.schemas ?? {};
  const configSchemas = Object.entries(schemas).filter(([name]) =>
    /Config.*InfoEncoded$/.test(name),
  );
  console.log(
    JSON.stringify({
      status: 'LIVE_METADATA_ONLY',
      version: executable.version,
      executableSha256: executable.sha256,
      privateExecutableCopyVerified: true,
      configSchemas: configSchemas.map(([name, schema]) => ({ name, schema })),
      schemaDetails: Object.fromEntries(
        [
          'Config.ProviderEncoded',
          'Config.ModelEncoded',
          'Config.AgentEncoded',
          'Config.Worktree',
          'Model.Cost',
          'Model.Ref',
          'Permission.Ruleset',
          'Permission.Rule',
          'Permission.Source',
          'Permission.Reply',
        ].map((name) => [name, schemas[name]]),
      ),
      relevantSchemaNames: Object.keys(schemas).filter((name) =>
        /Config|Model|Cost|Permission|Policy/.test(name),
      ),
      paths: Object.entries(api.paths ?? {})
        .filter(([path]) => /session|event|model|provider|config|tool/.test(path))
        .map(([path, methods]) => ({
          path,
          methods: Object.entries(methods).map(([method, spec]) => ({
            method,
            operationId: spec.operationId,
            requestBody: spec.requestBody,
          })),
        })),
    }),
  );
  if (process.argv[3] === '--schema-only') {
    // The finally block still removes the private scratch runtime.
  } else {
    for (const path of [
      '/api/config',
      '/api/model',
      '/api/model/default',
      '/api/provider',
      '/api/agent',
    ]) {
      const response = readPrivateMetadata(runtime, executable, path);
      const data = response?.data ?? response;
      if (path === '/api/config') {
        const redacted = JSON.stringify(response, (key, value) =>
          /api.?key|token|secret|password|authorization/i.test(key) ? '[REDACTED]' : value,
        ).replaceAll(runtime.profileRoot.replaceAll('\\', '\\\\'), '<PRIVATE>');
        console.log(JSON.stringify({ path, response: JSON.parse(redacted) }));
      } else if (path === '/api/model') {
        console.log(
          JSON.stringify({
            path,
            count: Array.isArray(data) ? data.length : null,
            sample: Array.isArray(data)
              ? data.map(({ id, modelID, providerID, cost, enabled, capabilities }) => ({
                  id,
                  modelID,
                  providerID,
                  cost,
                  enabled,
                  capabilities,
                }))
              : { keys: Object.keys(data ?? {}) },
          }),
        );
      } else if (path === '/api/provider' || path === '/api/agent') {
        console.log(
          JSON.stringify({
            path,
            count: Array.isArray(data) ? data.length : null,
            keys: Array.isArray(data)
              ? data.map((value) => Object.keys(value))
              : Object.keys(data ?? {}),
          }),
        );
      } else {
        console.log(
          JSON.stringify({
            path,
            model: {
              id: data?.id,
              modelID: data?.modelID,
              providerID: data?.providerID,
              cost: data?.cost,
            },
          }),
        );
      }
    }
  }
} finally {
  // Only the scratch directory created above is removed; never a user profile.
  if (
    dirname(resolve(temporaryRoot)) !== resolve(tmpdir()) ||
    !temporaryRoot.includes('academic-opencode-metadata-')
  ) {
    throw new Error('UNSAFE_PROBE_CLEANUP');
  }
  rmSync(temporaryRoot, { recursive: true, force: true });
}
