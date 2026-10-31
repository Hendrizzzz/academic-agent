import { isAbsolute, resolve, dirname, relative, sep } from 'node:path';
import { writeFileSync, openSync, fsyncSync, closeSync, unlinkSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { classifyCost, modelKey, parseCatalog, unwrap, object } from './catalog.ts';
import { digest } from './eligibility.ts';
import { secureProfile } from '../../transport/profile.ts';
import { renameWithRetry } from '../../store/files.ts';
import type { CatalogModel } from './catalog.ts';
import type { PrivateRuntime } from './private-server.ts';
import { assertOwnedRuntime, recordGeneratedConfiguration } from './private-server.ts';
import { safeGeneratedConfiguration } from './startup.ts';

interface Policy {
  action: 'provider.use' | 'tool.use' | 'integration.use';
  resource: string;
  effect: 'allow' | 'deny';
}
interface Permission {
  action: string;
  resource: string;
  effect: 'allow' | 'deny';
}

function within(root: string, path: string): boolean {
  const suffix = relative(resolve(root), resolve(path));
  return (
    suffix.length > 0 && suffix !== '..' && !suffix.startsWith('..' + sep) && !isAbsolute(suffix)
  );
}

export function buildConfiguration(input: {
  model: string;
  catalog: CatalogModel[];
  workspace: string;
  runtimeRoot: string;
}) {
  const models = parseCatalog(input.catalog);
  const selected = models.find((model) => modelKey(model) === input.model && model.enabled);
  if (!selected || classifyCost(selected.cost) !== 'FREE') throw new Error('MODEL_NOT_FREE');
  if (
    !isAbsolute(input.workspace) ||
    !isAbsolute(input.runtimeRoot) ||
    !within(join(dirname(input.runtimeRoot), 'workspaces'), input.workspace) ||
    within(input.workspace, input.runtimeRoot) ||
    within(input.runtimeRoot, input.workspace) ||
    /[\x00-\x1f*?{}\[\]]/.test(input.workspace)
  )
    throw new Error('UNSAFE_WORKSPACE');
  const workspace = resolve(input.workspace).replaceAll('\\', '/');
  const runtimeRoot = resolve(input.runtimeRoot).replaceAll('\\', '/');
  const policies: Policy[] = [
    { action: 'provider.use', resource: '*', effect: 'deny' },
    { action: 'provider.use', resource: selected.providerID, effect: 'allow' },
    { action: 'integration.use', resource: '*', effect: 'deny' },
    { action: 'tool.use', resource: '*', effect: 'deny' },
  ];
  const permissions: Permission[] = [{ action: '*', resource: '*', effect: 'deny' }];
  for (const action of ['read', 'write', 'edit']) {
    policies.push({ action: 'tool.use', resource: `${action}:${workspace}/**`, effect: 'allow' });
    policies.push({ action: 'tool.use', resource: `${action}:${runtimeRoot}/**`, effect: 'deny' });
    permissions.push({ action, resource: `${workspace}/**`, effect: 'allow' });
    permissions.push({ action, resource: `${runtimeRoot}/**`, effect: 'deny' });
  }
  for (const agent of ['general', 'explore']) {
    policies.push({ action: 'tool.use', resource: `task:${agent}`, effect: 'allow' });
    permissions.push({ action: 'task', resource: agent, effect: 'allow' });
  }
  const agents = Object.fromEntries(
    ['academic', 'build', 'general', 'explore', 'title', 'summary', 'compaction'].map((name) => [
      name,
      {
        model: input.model,
        disabled: false,
        permissions,
        mode:
          name === 'academic' || name === 'build'
            ? 'primary'
            : name === 'general' || name === 'explore'
              ? 'subagent'
              : 'all',
        hidden: ['title', 'summary', 'compaction'].includes(name),
        steps: 64,
      },
    ]),
  );
  const providerModels = Object.fromEntries(
    models
      .filter((model) => model.providerID === selected.providerID)
      .map((model) => [model.id, { disabled: classifyCost(model.cost) !== 'FREE' }]),
  );
  return {
    $schema: '',
    shell: '',
    model: input.model,
    default_agent: 'academic',
    update: 'disable',
    share: 'disabled',
    enterprise: {},
    username: 'Academic Agent',
    permissions,
    policies,
    agents,
    snapshots: false,
    watcher: { ignore: ['**/*'] },
    formatter: false,
    lsp: false,
    media: {
      image: { auto_resize: false, max_width: 4096, max_height: 4096, max_base64_bytes: 8388608 },
    },
    tool_output: { max_lines: 5000, max_bytes: 1048576 },
    mcp: { servers: {}, timeout: { startup: 1000, catalog: 1000, execution: 1000 } },
    compaction: { auto: false, keep: { tokens: 0 }, buffer: 0 },
    skills: [],
    commands: {},
    instructions: [],
    references: {},
    websearch: false,
    plugins: [],
    worktree: { directory: join(input.runtimeRoot, 'disabled-worktrees') },
    warming: false,
    providers: { [selected.providerID]: { models: providerModels } },
    experimental: {
      portable_shell_scanner: false,
      todo: false,
      background_compaction: false,
      subagent_depth: 2,
      location_idle_timeout: false,
      policies: [],
    },
  };
}

// Source identity is separate from enforcement proof. This does not claim that
// policy precedence or tool denial works; those require no-call behavioral probes.
export function normalizeConfiguration(value: unknown): Record<string, unknown> {
  const configuration = object(structuredClone(value));
  if (!configuration) throw new Error('UNVERIFIED_CONFIG');
  function modelReference(model: unknown): Record<string, unknown> {
    if (typeof model === 'string') {
      const match = /^([^/#]+)\/([^#]+)(?:#([^#]+))?$/.exec(model);
      if (!match) throw new Error('UNVERIFIED_CONFIG');
      return { providerID: match[1], model: match[2], ...(match[3] ? { variant: match[3] } : {}) };
    }
    const reference = object(model);
    if (
      !reference ||
      typeof reference.providerID !== 'string' ||
      typeof reference.model !== 'string' ||
      (reference.variant !== undefined && typeof reference.variant !== 'string') ||
      Object.keys(reference).some((key) => !['providerID', 'model', 'variant'].includes(key))
    )
      throw new Error('UNVERIFIED_CONFIG');
    return reference;
  }
  if (configuration.model !== undefined) configuration.model = modelReference(configuration.model);
  const agents = object(configuration.agents);
  if (agents)
    for (const value of Object.values(agents)) {
      const agent = object(value);
      if (!agent) throw new Error('UNVERIFIED_CONFIG');
      if (agent.model !== undefined) agent.model = modelReference(agent.model);
    }
  // Observed v2.1.4 serialization elides only these empty collections. An MCP
  // object containing only empty servers is omitted as a whole. Nonempty
  // values remain in the digest; unrelated missing fields are never normalized.
  if (!Object.hasOwn(configuration, 'mcp')) configuration.mcp = { servers: {} };
  const mcp = object(configuration.mcp),
    experimental = object(configuration.experimental);
  if (mcp && !Object.hasOwn(mcp, 'servers')) mcp.servers = {};
  if (experimental && !Object.hasOwn(experimental, 'policies')) experimental.policies = [];
  return configuration;
}

export function verifyConfigurationSources(
  runtime: PrivateRuntime,
  response: unknown,
  expected: unknown,
) {
  assertOwnedRuntime(runtime);
  const sources = unwrap(response);
  if (!Array.isArray(sources) || sources.length === 0) throw new Error('UNVERIFIED_CONFIG_SOURCE');
  let documents = 0;
  const expectedPath = resolve(runtime.configPath).toLowerCase();
  for (const value of sources) {
    const source = object(value);
    if (!source || typeof source.path !== 'string' || !isAbsolute(source.path))
      throw new Error('UNVERIFIED_CONFIG_SOURCE');
    const sourcePath = resolve(source.path).toLowerCase();
    if (source.type === 'directory') {
      if (sourcePath !== dirname(expectedPath)) throw new Error('UNVERIFIED_CONFIG_SOURCE');
    } else if (source.type === 'document' && sourcePath === expectedPath) {
      if (digest(normalizeConfiguration(source.info)) !== digest(normalizeConfiguration(expected)))
        throw new Error('CONFIGURATION_DRIFT');
      documents++;
    } else throw new Error('UNVERIFIED_CONFIG_SOURCE');
  }
  if (documents === 0) throw new Error('UNVERIFIED_CONFIG_SOURCE');
  return {
    verified: true as const,
    configurationDigest: digest(normalizeConfiguration(expected)),
    sourceDigest: digest(sources),
  };
}

export function writeRuntimeConfiguration(
  runtime: PrivateRuntime,
  configuration: ReturnType<typeof buildConfiguration>,
) {
  assertOwnedRuntime(runtime);
  if (!safeGeneratedConfiguration(configuration, runtime.root))
    throw new Error('UNSAFE_RUNTIME_CONFIG');
  secureProfile(runtime.profileRoot);
  const temporary = join(dirname(runtime.configPath), `generated-${randomUUID()}.tmp`);
  let renamed = false;
  try {
    writeFileSync(temporary, JSON.stringify(configuration, null, 2) + '\n', {
      flag: 'wx',
      mode: 0o600,
    });
    const descriptor = openSync(temporary, 'r+');
    try {
      fsyncSync(descriptor);
    } finally {
      closeSync(descriptor);
    }
    renameWithRetry(temporary, runtime.configPath);
    renamed = true;
    recordGeneratedConfiguration(runtime);
  } finally {
    if (!renamed && existsSync(temporary)) unlinkSync(temporary);
  }
  return digest(normalizeConfiguration(configuration));
}
